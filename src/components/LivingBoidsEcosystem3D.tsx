import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  DEFAULT_WATER_LEVEL,
  DEFAULT_WORLD_LIMIT,
  SHALLOW_FISH_MAX_CAPACITY,
  SKY_BIRDS_MAX_CAPACITY,
  createShallowFishBoidsPool,
  createSkyBirdsBoidsPool,
  resolveBirdColorRgb,
  resolveBoidsActiveCaps,
  resolveFishColorRgb,
  resolveShallowFishVisibility,
  resolveSkyBirdsVisibilityAndAltitudeScale,
  stepShallowFishBoidsInPlace,
  stepSkyBirdsBoidsInPlace,
  writeBoidInstanceMatrixInPlace,
  type BoidsGroundSampler,
  type ShallowFishBoidsPool,
  type SkyBirdsBoidsPool,
} from '../utils/livingBoidsEcosystemEngine';

export interface LivingBoidsEcosystem3DProps {
  planetId?: string;
  oceanLevel?: number;
  worldLimit?: number;
  getGroundY: BoidsGroundSampler;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  timeOfDayRef?: React.MutableRefObject<number>;
  graphicsQuality?: GraphicsQuality | string | null;
  isAutoLite?: boolean;
  prefersReducedMotion: boolean;
  isHellModeActive: boolean;
  isModalOverlayOpen?: boolean;
  isIranShahrActive?: boolean;
}

// Reusable scratch color used strictly during mount / palette refresh (never inside useFrame)
const _initColor = new THREE.Color();

interface ScalarUniformRef {
  value: number;
}

interface BoidsShaderUniforms {
  readonly uBoidsTime: ScalarUniformRef;
  readonly uBoidsAmp: ScalarUniformRef;
}

function pushTri(
  out: number[],
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
): void {
  out.push(ax, ay, az, bx, by, bz, cx, cy, cz);
}

/**
 * Low-Poly sculpted sky bird BufferGeometry facing +Z with swept wings on +-X.
 * 10 crisp flat-shaded triangles per bird -> tiny GPU vertex budget even at 36 birds.
 */
function buildLowPolyBirdGeometry(capacity: number, phaseArray: Float32Array): THREE.BufferGeometry {
  const verts: number[] = [];

  // Fuselage top-left & top-right (nose +Z -> tail -Z)
  pushTri(verts, 0, 0.24, 0.2, -0.34, 0.04, 0.0, 0, 0.02, 1.48); // upper beak-left
  pushTri(verts, 0, 0.24, 0.2, 0, 0.02, 1.48, 0.34, 0.04, 0.0); // upper beak-right
  pushTri(verts, 0, 0.24, 0.2, 0, 0.04, -1.35, -0.34, 0.04, 0.0); // dorsal-left
  pushTri(verts, 0, 0.24, 0.2, 0.34, 0.04, 0.0, 0, 0.04, -1.35); // dorsal-right

  // Lower keel (belly)
  pushTri(verts, 0, -0.18, 0.15, 0, 0.02, 1.48, -0.34, 0.04, 0.0);
  pushTri(verts, 0, -0.18, 0.15, 0.34, 0.04, 0.0, 0, 0.02, 1.48);

  // Forked tail fan
  pushTri(verts, 0, 0.06, -0.78, -0.58, 0.08, -1.78, 0, 0.02, -1.28);
  pushTri(verts, 0, 0.06, -0.78, 0, 0.02, -1.28, 0.58, 0.08, -1.78);

  // Swept left wing (inner + outer tapered feather tip)
  pushTri(verts, -0.22, 0.08, 0.42, -1.45, 0.18, -0.15, -0.22, 0.05, -0.52);
  pushTri(verts, -1.45, 0.18, -0.15, -2.55, 0.04, -0.82, -0.22, 0.05, -0.52);

  // Swept right wing (inner + outer tapered feather tip)
  pushTri(verts, 0.22, 0.08, 0.42, 0.22, 0.05, -0.52, 1.45, 0.18, -0.15);
  pushTri(verts, 1.45, 0.18, -0.15, 0.22, 0.05, -0.52, 2.55, 0.04, -0.82);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('aBoidPhase', new THREE.InstancedBufferAttribute(phaseArray.slice(0, capacity), 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Low-Poly sculpted shallow-water fish BufferGeometry facing +Z.
 * Streamlined diamond fuselage + dorsal crest + forked tail + subtle side fins.
 */
function buildLowPolyFishGeometry(capacity: number, phaseArray: Float32Array): THREE.BufferGeometry {
  const verts: number[] = [];

  // Nose (+Z) to mid-body diamond hull
  pushTri(verts, 0, 0.02, 1.18, -0.28, 0.02, 0.12, 0, 0.34, 0.18); // top-left front
  pushTri(verts, 0, 0.02, 1.18, 0, 0.34, 0.18, 0.28, 0.02, 0.12); // top-right front
  pushTri(verts, 0, 0.02, 1.18, 0, -0.28, 0.12, -0.28, 0.02, 0.12); // bot-left front
  pushTri(verts, 0, 0.02, 1.18, 0.28, 0.02, 0.12, 0, -0.28, 0.12); // bot-right front

  // Mid-body to tail peduncle (-Z)
  pushTri(verts, 0, 0.34, 0.18, -0.28, 0.02, 0.12, 0, 0.02, -0.92); // top-left back
  pushTri(verts, 0, 0.34, 0.18, 0, 0.02, -0.92, 0.28, 0.02, 0.12); // top-right back
  pushTri(verts, 0, -0.28, 0.12, 0, 0.02, -0.92, -0.28, 0.02, 0.12); // bot-left back
  pushTri(verts, 0, -0.28, 0.12, 0.28, 0.02, 0.12, 0, 0.02, -0.92); // bot-right back

  // Forked tail fin (oscillates smoothly in vertex shader)
  pushTri(verts, 0, 0.02, -0.78, 0, 0.48, -1.62, 0, -0.02, -1.22);
  pushTri(verts, 0, 0.02, -0.78, 0, -0.02, -1.22, 0, -0.44, -1.58);

  // Dorsal crest fin
  pushTri(verts, 0, 0.24, 0.22, 0, 0.56, -0.18, 0, 0.14, -0.52);

  // Small pectoral fins
  pushTri(verts, -0.24, -0.02, 0.22, -0.64, -0.08, -0.14, -0.2, -0.04, -0.22);
  pushTri(verts, 0.24, -0.02, 0.22, 0.2, -0.04, -0.22, 0.64, -0.08, -0.14);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('aBoidPhase', new THREE.InstancedBufferAttribute(phaseArray.slice(0, capacity), 1));
  geo.computeVertexNormals();
  return geo;
}

function createBirdFlapMaterial(uniforms: BoidsShaderUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0.06,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'takvin-boids-bird-flap-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBoidsTime = uniforms.uBoidsTime;
    shader.uniforms.uBoidsAmp = uniforms.uBoidsAmp;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
attribute float aBoidPhase;
uniform float uBoidsTime;
uniform float uBoidsAmp;`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
float takvinWingSpan = abs(position.x);
float takvinWingMask = smoothstep(0.18, 2.25, takvinWingSpan);
float takvinFlapWave = sin(uBoidsTime * 9.2 + aBoidPhase);
transformed.y += takvinFlapWave * takvinWingMask * uBoidsAmp;
transformed.z -= abs(takvinFlapWave) * takvinWingMask * uBoidsAmp * 0.14;`,
    );
  };
  mat.needsUpdate = true;
  return mat;
}

function createFishSwimMaterial(uniforms: BoidsShaderUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#38bdf8',
    emissiveIntensity: 0.34,
    roughness: 0.38,
    metalness: 0.24,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'takvin-boids-fish-swim-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBoidsTime = uniforms.uBoidsTime;
    shader.uniforms.uBoidsAmp = uniforms.uBoidsAmp;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
attribute float aBoidPhase;
uniform float uBoidsTime;
uniform float uBoidsAmp;`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
float takvinTailMask = smoothstep(0.42, -1.62, position.z);
float takvinSwimWave = sin(uBoidsTime * 11.4 + aBoidPhase + position.z * 3.6);
transformed.x += takvinSwimWave * takvinTailMask * uBoidsAmp;`,
    );
  };
  mat.needsUpdate = true;
  return mat;
}

function syncPoolToInstancedMesh(
  mesh: THREE.InstancedMesh,
  pool: SkyBirdsBoidsPool | ShallowFishBoidsPool,
  activeCount: number,
): void {
  const rawArr = mesh.instanceMatrix.array as Float32Array;
  const count = Math.max(0, Math.min(pool.capacity, activeCount));
  const posX = pool.posX;
  const posY = pool.posY;
  const posZ = pool.posZ;
  const yaw = pool.yaw;
  const pitch = pool.pitch;
  const roll = pool.roll;
  const scale = pool.scale;

  for (let i = 0; i < count; i += 1) {
    writeBoidInstanceMatrixInPlace(
      rawArr,
      i,
      posX[i],
      posY[i],
      posZ[i],
      yaw[i],
      pitch[i],
      roll[i],
      scale[i],
    );
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Lightweight 3D Boids Ecosystem (EXACTLY 2 Draw Calls: 1 sky-bird InstancedMesh + 1 shallow-fish InstancedMesh).
 * - Zero new lights.
 * - Zero heap allocations in `useFrame`.
 * - Deterministic `.dispose()` cleanup on unmount / planet change.
 */
export const LivingBoidsEcosystem3D: React.FC<LivingBoidsEcosystem3DProps> = React.memo(
  ({
    planetId = 'default',
    oceanLevel = DEFAULT_WATER_LEVEL,
    worldLimit = DEFAULT_WORLD_LIMIT,
    getGroundY,
    focusTargetRef,
    timeOfDayRef,
    graphicsQuality = 'medium',
    isAutoLite = false,
    prefersReducedMotion,
    isHellModeActive,
    isModalOverlayOpen = false,
    isIranShahrActive = false,
  }) => {
    const birdMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const fishMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const frameCounterRef = useRef(0);
    const birdDtAccumRef = useRef(0);
    const fishDtAccumRef = useRef(0);
    const getGroundYRef = useRef<BoidsGroundSampler>(getGroundY);
    getGroundYRef.current = getGroundY;

    const birdUniformsRef = useRef<BoidsShaderUniforms>({
      uBoidsTime: { value: 0 },
      uBoidsAmp: { value: prefersReducedMotion ? 0 : 0.72 },
    });
    const fishUniformsRef = useRef<BoidsShaderUniforms>({
      uBoidsTime: { value: 0 },
      uBoidsAmp: { value: prefersReducedMotion ? 0 : 0.28 },
    });

    const caps = useMemo(
      () => resolveBoidsActiveCaps(graphicsQuality, isAutoLite),
      [graphicsQuality, isAutoLite],
    );

    // Deterministic SoA pools rebuilt only when planet identity or water level changes
    const ecosystems = useMemo(() => {
      const fx = focusTargetRef?.current?.x ?? 0;
      const fz = focusTargetRef?.current?.z ?? 420;
      const seed = `${planetId}|${oceanLevel.toFixed(2)}|${isIranShahrActive ? 'iran' : 'std'}`;

      const birdPool = createSkyBirdsBoidsPool({
        seed,
        quality: graphicsQuality,
        isAutoLite,
        waterLevel: oceanLevel,
        worldLimit,
        focusX: fx,
        focusZ: fz,
        getGroundY: getGroundYRef.current,
      });

      const fishPool = createShallowFishBoidsPool({
        seed,
        quality: graphicsQuality,
        isAutoLite,
        waterLevel: oceanLevel,
        worldLimit,
        focusX: fx,
        focusZ: fz,
        getGroundY: getGroundYRef.current,
      });

      return { birdPool, fishPool };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [planetId, oceanLevel, worldLimit, isIranShahrActive]);

    // Build GPU geometries & materials once per ecosystem instance and dispose deterministically
    const gpuResources = useMemo(() => {
      const birdGeo = buildLowPolyBirdGeometry(SKY_BIRDS_MAX_CAPACITY, ecosystems.birdPool.phase);
      const fishGeo = buildLowPolyFishGeometry(SHALLOW_FISH_MAX_CAPACITY, ecosystems.fishPool.phase);
      const birdMat = createBirdFlapMaterial(birdUniformsRef.current);
      const fishMat = createFishSwimMaterial(fishUniformsRef.current);
      return { birdGeo, fishGeo, birdMat, fishMat };
    }, [ecosystems]);

    useEffect(() => {
      return () => {
        gpuResources.birdGeo.dispose();
        gpuResources.birdMat.dispose();
        gpuResources.fishGeo.dispose();
        gpuResources.fishMat.dispose();
      };
    }, [gpuResources]);

    // Populate initial instance colors & transforms on mount / palette / cap change
    useEffect(() => {
      const birdMesh = birdMeshRef.current;
      const fishMesh = fishMeshRef.current;
      const { birdPool, fishPool } = ecosystems;

      if (birdMesh) {
        for (let i = 0; i < SKY_BIRDS_MAX_CAPACITY; i += 1) {
          const rgb = resolveBirdColorRgb(i, isIranShahrActive);
          _initColor.setRGB(rgb.r, rgb.g, rgb.b);
          birdMesh.setColorAt(i, _initColor);
        }
        if (birdMesh.instanceColor) birdMesh.instanceColor.needsUpdate = true;
        birdPool.activeCount = Math.min(birdPool.capacity, caps.birds);
        syncPoolToInstancedMesh(birdMesh, birdPool, birdPool.activeCount);
      }

      if (fishMesh) {
        for (let i = 0; i < SHALLOW_FISH_MAX_CAPACITY; i += 1) {
          const rgb = resolveFishColorRgb(fishPool.colorVariant[i], isIranShahrActive);
          _initColor.setRGB(rgb.r, rgb.g, rgb.b);
          fishMesh.setColorAt(i, _initColor);
        }
        if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true;
        const fishHasSpots = fishPool.activeCount > 0 || fishPool.anchorRadius[0] > 0;
        const targetFishCount = fishHasSpots ? Math.min(fishPool.capacity, caps.fish) : 0;
        fishPool.activeCount = targetFishCount;
        syncPoolToInstancedMesh(fishMesh, fishPool, targetFishCount);
      }

      birdDtAccumRef.current = 0;
      fishDtAccumRef.current = 0;
    }, [ecosystems, caps.birds, caps.fish, isIranShahrActive]);

    // Zero-allocation per-frame Boids tick + GPU uniform update
    useFrame((_state, rawDelta) => {
      const birdMesh = birdMeshRef.current;
      const fishMesh = fishMeshRef.current;

      // Hard pause when modal overlay is open or in Hell Mode
      if (isModalOverlayOpen) {
        return;
      }

      if (isHellModeActive) {
        if (birdMesh) birdMesh.visible = false;
        if (fishMesh) fishMesh.visible = false;
        return;
      }

      const { birdPool, fishPool } = ecosystems;
      const hours = timeOfDayRef ? timeOfDayRef.current : 12;
      const birdVis = resolveSkyBirdsVisibilityAndAltitudeScale(false, hours);
      const fishVisible = resolveShallowFishVisibility(false, fishPool.activeCount);

      if (birdMesh) {
        birdMesh.visible = birdVis.visible && caps.birds > 0;
      }
      if (fishMesh) {
        fishMesh.visible = fishVisible && caps.fish > 0;
      }

      // Freeze motion & vertex shader deformation completely when prefersReducedMotion is enabled
      if (prefersReducedMotion) {
        birdUniformsRef.current.uBoidsAmp.value = 0;
        fishUniformsRef.current.uBoidsAmp.value = 0;
        return;
      }

      birdUniformsRef.current.uBoidsAmp.value = isAutoLite ? 0.54 : 0.72;
      fishUniformsRef.current.uBoidsAmp.value = isAutoLite ? 0.18 : 0.28;

      const dt = Number.isFinite(rawDelta) ? Math.min(0.05, Math.max(0, rawDelta)) : 0;
      if (dt <= 0) return;

      birdUniformsRef.current.uBoidsTime.value += dt;
      fishUniformsRef.current.uBoidsTime.value += dt;

      frameCounterRef.current = (frameCounterRef.current + 1) & 0xffff;
      const stride = caps.stepEveryNFrames;

      birdDtAccumRef.current += dt;
      fishDtAccumRef.current += dt;

      if (stride > 1 && frameCounterRef.current % stride !== 0) {
        return;
      }

      const stepBirdDt = Math.min(0.08, birdDtAccumRef.current);
      const stepFishDt = Math.min(0.08, fishDtAccumRef.current);
      birdDtAccumRef.current = 0;
      fishDtAccumRef.current = 0;

      if (birdMesh && birdMesh.visible) {
        stepSkyBirdsBoidsInPlace(birdPool, stepBirdDt, {
          activeCount: caps.birds,
          prefersReducedMotion: false,
          isHellModeActive: false,
          isModalOverlayOpen: false,
          timeOfDayHours: hours,
          waterLevel: oceanLevel,
          worldLimit,
          getGroundY: getGroundYRef.current,
        });
        syncPoolToInstancedMesh(birdMesh, birdPool, birdPool.activeCount);
      }

      if (fishMesh && fishMesh.visible) {
        stepShallowFishBoidsInPlace(fishPool, stepFishDt, {
          activeCount: caps.fish,
          prefersReducedMotion: false,
          isHellModeActive: false,
          isModalOverlayOpen: false,
          waterLevel: oceanLevel,
          worldLimit,
          getGroundY: getGroundYRef.current,
        });
        syncPoolToInstancedMesh(fishMesh, fishPool, fishPool.activeCount);
      }
    });

    if (isHellModeActive) {
      return null;
    }

    return (
      <group name="living_boids_ecosystem_group">
        <instancedMesh
          ref={birdMeshRef}
          name="sky_birds_boids_instanced"
          args={[gpuResources.birdGeo, gpuResources.birdMat, SKY_BIRDS_MAX_CAPACITY]}
          frustumCulled={false}
          castShadow={false}
          receiveShadow={false}
        />
        <instancedMesh
          ref={fishMeshRef}
          name="shallow_fish_boids_instanced"
          args={[gpuResources.fishGeo, gpuResources.fishMat, SHALLOW_FISH_MAX_CAPACITY]}
          frustumCulled={false}
          castShadow={false}
          receiveShadow={false}
        />
      </group>
    );
  },
);

LivingBoidsEcosystem3D.displayName = 'LivingBoidsEcosystem3D';
