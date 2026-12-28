import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingDayNightPaletteState } from '../utils/livingDayNightPaletteEngine';
import type { LivingSpringPlacementState } from '../utils/livingSpringPlacementEngine';
import type { LivingSettlementWindowsState } from '../utils/livingSettlementWindowsEngine';
import type { LivingBioluminescentFloraState } from '../utils/livingBioluminescentFloraEngine';
import type { LivingCrystalGeodeState } from '../utils/livingCrystalGeodeEngine';
import type { LivingTectonicVolcanismState } from '../utils/livingTectonicVolcanismEngine';
import {
  disposeLivingValleyMistAndGlowResources,
  type LivingValleyMistAndGlowState,
  MAX_SELECTIVE_GLOW_HALOS,
  MAX_VALLEY_MIST_BANKS,
  stepLivingValleyMistAndGlow,
  type StepLivingValleyMistAndGlowOptions,
} from '../utils/livingValleyMistAndGlowEngine';

export interface LivingValleyMistAndGlow3DProps {
  grid: LivingTerrainGrid;
  valleyMistGlow: LivingValleyMistAndGlowState;
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  dayNight?: LivingDayNightPaletteState | null;
  settlementWindows?: LivingSettlementWindowsState | null;
  placementState?: LivingSpringPlacementState | null;
  bioluminescentFlora?: LivingBioluminescentFloraState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  /** When false, renders mist sprites & glow halos without overriding scene.fog near/far (e.g. Planet3D world-scale fog). Defaults to true. */
  syncSceneFog?: boolean;
}

/**
 * Generates a soft power-of-2 elliptical wisp DataTexture for horizon-matched valley mist sprites.
 * Pure typed-array math (SSR/Vitest safe, zero external asset 404s).
 */
export function createValleyMistSpriteTexture(size = 128): THREE.DataTexture {
  const safeSize = Number.isFinite(size) && size >= 16 ? Math.trunc(size) : 128;
  const data = new Uint8Array(safeSize * safeSize * 4);
  const half = (safeSize - 1) * 0.5;

  for (let y = 0; y < safeSize; y += 1) {
    const ny = (y - half) / half;
    for (let x = 0; x < safeSize; x += 1) {
      const nx = (x - half) / half;
      const r2 = nx * nx * 0.92 + ny * ny * 1.18;
      const gaussian = Math.exp(-r2 * 2.85);
      // Soft wispy lobe modulation without harsh edges
      const lobe = 0.86 + 0.14 * Math.cos(nx * 3.1 + ny * 2.3);
      const edgeFade = Math.max(0, 1 - Math.sqrt(nx * nx + ny * ny));
      const alpha01 = Math.min(1, Math.max(0, gaussian * lobe * edgeFade * 1.28));
      const idx = (y * safeSize + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha01 * 255);
    }
  }

  const texture = new THREE.DataTexture(
    data,
    safeSize,
    safeSize,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a smooth radial selective-bloom DataTexture for additive glow Sprite halos
 * (lightweight mobile-friendly replacement for heavy EffectComposer post-processing).
 */
export function createSelectiveGlowHaloTexture(size = 128): THREE.DataTexture {
  const safeSize = Number.isFinite(size) && size >= 16 ? Math.trunc(size) : 128;
  const data = new Uint8Array(safeSize * safeSize * 4);
  const half = (safeSize - 1) * 0.5;

  for (let y = 0; y < safeSize; y += 1) {
    const ny = (y - half) / half;
    for (let x = 0; x < safeSize; x += 1) {
      const nx = (x - half) / half;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const innerCore = Math.exp(-(dist * dist) * 14.0);
      const outerBloom = Math.exp(-(dist * dist) * 3.8) * 0.52;
      const edgeClip = Math.max(0, 1 - dist);
      const alpha01 = Math.min(1, Math.max(0, (innerCore + outerBloom) * edgeClip));
      const idx = (y * safeSize + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha01 * 255);
    }
  }

  const texture = new THREE.DataTexture(
    data,
    safeSize,
    safeSize,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

// Pre-allocated module-level math scratch objects for 100% Zero-Allocation useFrame billboarding
const _billboardPos = new THREE.Vector3();
const _billboardQuat = new THREE.Quaternion();
const _billboardSpinQuat = new THREE.Quaternion();
const _billboardScale = new THREE.Vector3();
const _billboardMat4 = new THREE.Matrix4();
const _billboardZAxis = new THREE.Vector3(0, 0, 1);

export const LivingValleyMistAndGlow3D: React.FC<LivingValleyMistAndGlow3DProps> = ({
  grid,
  valleyMistGlow,
  flow = null,
  moisture = null,
  atmosphere = null,
  dayNight = null,
  settlementWindows = null,
  placementState = null,
  bioluminescentFlora = null,
  crystalGeode = null,
  volcanism = null,
  stepSimulation = false,
  prefersReducedMotion = false,
  syncSceneFog = true,
}) => {
  const { scene, camera } = useThree();
  const mistMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const glowMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevMistCountRef = useRef<number>(-1);
  const prevGlowCountRef = useRef<number>(-1);

  const stepOptionsRef = useRef<StepLivingValleyMistAndGlowOptions>({
    flow,
    moisture,
    atmosphere,
    dayNight,
    settlementWindows,
    placementState,
    bioluminescentFlora,
    crystalGeode,
    volcanism,
    applyToAtmosphereFog: true,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow;
  stepOptionsRef.current.moisture = moisture;
  stepOptionsRef.current.atmosphere = atmosphere;
  stepOptionsRef.current.dayNight = dayNight;
  stepOptionsRef.current.settlementWindows = settlementWindows;
  stepOptionsRef.current.placementState = placementState;
  stepOptionsRef.current.bioluminescentFlora = bioluminescentFlora;
  stepOptionsRef.current.crystalGeode = crystalGeode;
  stepOptionsRef.current.volcanism = volcanism;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  // Pre-allocated textures (Zero-Allocation in useFrame)
  const mistTexture = useMemo(() => createValleyMistSpriteTexture(128), []);
  const glowTexture = useMemo(() => createSelectiveGlowHaloTexture(128), []);

  // Batched billboard geometries: 2 draw calls total instead of 68 individual Sprites/Materials
  const { mistGeometry, mistOpacityAttr } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const opacityAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_VALLEY_MIST_BANKS),
      1,
    );
    geo.setAttribute('aInstanceOpacity', opacityAttr);
    return { mistGeometry: geo, mistOpacityAttr: opacityAttr };
  }, []);

  const glowGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  const mistMaterial = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTexture,
      color: '#ffffff',
      transparent: true,
      opacity: 1,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      toneMapped: true,
    });
    mat.customProgramCacheKey = () => 'takvin_instanced_valley_mist_v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aInstanceOpacity;
varying float vInstanceOpacity;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  vInstanceOpacity = aInstanceOpacity;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vInstanceOpacity;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `gl_FragColor.a *= vInstanceOpacity;
#include <dithering_fragment>`,
        );
    };
    return mat;
  }, [mistTexture]);

  const glowMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        color: '#ffffff',
        transparent: true,
        opacity: 1,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [glowTexture],
  );

  // Pre-allocate instanceColor buffers once so useFrame writes directly into Float32Arrays (zero GC)
  useEffect(() => {
    const mistMesh = mistMeshRef.current;
    if (mistMesh) {
      if (!mistMesh.instanceColor) {
        mistMesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(MAX_VALLEY_MIST_BANKS * 3),
          3,
        );
      }
      mistMesh.count = 0;
      mistMesh.visible = false;
    }

    const glowMesh = glowMeshRef.current;
    if (glowMesh) {
      if (!glowMesh.instanceColor) {
        glowMesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(MAX_SELECTIVE_GLOW_HALOS * 3),
          3,
        );
      }
      glowMesh.count = 0;
      glowMesh.visible = false;
    }
  }, []);

  useEffect(() => {
    return () => {
      disposeLivingValleyMistAndGlowResources(
        mistGeometry,
        glowGeometry,
        mistMaterial,
        glowMaterial,
        mistTexture,
        glowTexture,
      );
    };
  }, [glowGeometry, glowMaterial, glowTexture, mistGeometry, mistMaterial, mistTexture]);

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingValleyMistAndGlow(grid, valleyMistGlow, delta, stepOptionsRef.current);
    }

    // Keep linear scene.fog tightly matched to calibrated horizon mist bounds (zero GC)
    if (syncSceneFog && scene.fog instanceof THREE.Fog) {
      scene.fog.color.setRGB(
        valleyMistGlow.horizonMistRgb[0],
        valleyMistGlow.horizonMistRgb[1],
        valleyMistGlow.horizonMistRgb[2],
      );
      scene.fog.near = valleyMistGlow.calibratedFogNear;
      scene.fog.far = valleyMistGlow.calibratedFogFar;
    }

    // 1. Update batched valley mist InstancedMesh in-place (1 draw call max)
    const mistMesh = mistMeshRef.current;
    if (mistMesh) {
      const showMist = valleyMistGlow.enabled && valleyMistGlow.mistEnabled;
      const activeMistCount = showMist ? valleyMistGlow.activeMistBankCount : 0;
      const matrixArray = mistMesh.instanceMatrix.array as Float32Array;
      const colorArray = mistMesh.instanceColor
        ? (mistMesh.instanceColor.array as Float32Array)
        : null;
      const opacityArray = mistOpacityAttr.array as Float32Array;

      let writtenMist = 0;
      const maxSlots = Math.min(activeMistCount, MAX_VALLEY_MIST_BANKS);
      for (let i = 0; i < maxSlots; i += 1) {
        const opacity = valleyMistGlow.mistComputedOpacity[i];
        if (!Number.isFinite(opacity) || opacity <= 0.005) continue;

        const wx = valleyMistGlow.mistComputedX[i];
        const wy = valleyMistGlow.mistComputedY[i];
        const wz = valleyMistGlow.mistComputedZ[i];
        const sx = valleyMistGlow.mistComputedScaleX[i];
        const sy = valleyMistGlow.mistComputedScaleY[i];
        const rotZ = valleyMistGlow.mistComputedRotation[i];

        if (
          !Number.isFinite(wx) ||
          !Number.isFinite(wy) ||
          !Number.isFinite(wz) ||
          !Number.isFinite(sx) ||
          !Number.isFinite(sy)
        ) {
          continue;
        }

        _billboardPos.set(wx, wy, wz);
        _billboardQuat.copy(camera.quaternion);
        if (Number.isFinite(rotZ) && Math.abs(rotZ) > 1e-4) {
          _billboardSpinQuat.setFromAxisAngle(_billboardZAxis, rotZ);
          _billboardQuat.multiply(_billboardSpinQuat);
        }
        _billboardScale.set(sx, sy, 1);
        _billboardMat4.compose(_billboardPos, _billboardQuat, _billboardScale);
        _billboardMat4.toArray(matrixArray, writtenMist * 16);

        if (colorArray) {
          const srcRgb = i * 3;
          const dstRgb = writtenMist * 3;
          colorArray[dstRgb] = valleyMistGlow.mistComputedRgb[srcRgb];
          colorArray[dstRgb + 1] = valleyMistGlow.mistComputedRgb[srcRgb + 1];
          colorArray[dstRgb + 2] = valleyMistGlow.mistComputedRgb[srcRgb + 2];
        }
        opacityArray[writtenMist] = opacity;
        writtenMist += 1;
      }

      mistMesh.count = writtenMist;
      mistMesh.visible = writtenMist > 0;
      if (writtenMist > 0 || prevMistCountRef.current > 0) {
        mistMesh.instanceMatrix.needsUpdate = true;
        if (mistMesh.instanceColor) {
          mistMesh.instanceColor.needsUpdate = true;
        }
        mistOpacityAttr.needsUpdate = true;
      }
      prevMistCountRef.current = writtenMist;
    }

    // 2. Update batched additive selective glow InstancedMesh in-place (1 draw call max)
    const glowMesh = glowMeshRef.current;
    if (glowMesh) {
      const showGlow = valleyMistGlow.enabled && valleyMistGlow.selectiveGlowEnabled;
      const activeGlowCount = showGlow ? valleyMistGlow.activeGlowHaloCount : 0;
      const matrixArray = glowMesh.instanceMatrix.array as Float32Array;
      const colorArray = glowMesh.instanceColor
        ? (glowMesh.instanceColor.array as Float32Array)
        : null;

      let writtenGlow = 0;
      const maxSlots = Math.min(activeGlowCount, MAX_SELECTIVE_GLOW_HALOS);
      for (let i = 0; i < maxSlots; i += 1) {
        const opacity = valleyMistGlow.haloComputedOpacity[i];
        if (!Number.isFinite(opacity) || opacity <= 0.008) continue;

        const wx = valleyMistGlow.haloComputedX[i];
        const wy = valleyMistGlow.haloComputedY[i];
        const wz = valleyMistGlow.haloComputedZ[i];
        const scale = valleyMistGlow.haloComputedScale[i];

        if (
          !Number.isFinite(wx) ||
          !Number.isFinite(wy) ||
          !Number.isFinite(wz) ||
          !Number.isFinite(scale) ||
          scale <= 0
        ) {
          continue;
        }

        _billboardPos.set(wx, wy, wz);
        _billboardScale.set(scale, scale, 1);
        _billboardMat4.compose(_billboardPos, camera.quaternion, _billboardScale);
        _billboardMat4.toArray(matrixArray, writtenGlow * 16);

        // Additive blending multiplies RGB by luminance weight directly without a custom shader
        if (colorArray) {
          const srcRgb = i * 3;
          const dstRgb = writtenGlow * 3;
          colorArray[dstRgb] = valleyMistGlow.haloComputedRgb[srcRgb] * opacity;
          colorArray[dstRgb + 1] = valleyMistGlow.haloComputedRgb[srcRgb + 1] * opacity;
          colorArray[dstRgb + 2] = valleyMistGlow.haloComputedRgb[srcRgb + 2] * opacity;
        }
        writtenGlow += 1;
      }

      glowMesh.count = writtenGlow;
      glowMesh.visible = writtenGlow > 0;
      if (writtenGlow > 0 || prevGlowCountRef.current > 0) {
        glowMesh.instanceMatrix.needsUpdate = true;
        if (glowMesh.instanceColor) {
          glowMesh.instanceColor.needsUpdate = true;
        }
      }
      prevGlowCountRef.current = writtenGlow;
    }
  });

  return (
    <group name="living_valley_mist_and_glow_3d">
      <instancedMesh
        ref={mistMeshRef}
        args={[mistGeometry, mistMaterial, MAX_VALLEY_MIST_BANKS]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={glowMeshRef}
        args={[glowGeometry, glowMaterial, MAX_SELECTIVE_GLOW_HALOS]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={6}
      />
    </group>
  );
};

export default LivingValleyMistAndGlow3D;
