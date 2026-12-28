/**
 * Takvin: Architect of Planets — Wave 6
 * Stylized Meadow Grass Tufts, Wildflowers (InstancedMesh + Living PBR Wind)
 * & Soft Moving Cloud Shadow Uniform Controller (0 extra Draw Calls).
 *
 * Engineering guarantees:
 * - Pure, deterministic, SSR/test-safe (zero side effects on import).
 * - Strict `Number.isFinite` guards on every numeric input.
 * - Adaptive quality caps: `high` full, `medium` 50%, `low`/Auto-Lite disabled.
 * - Maximum 2 InstancedMeshes (1 grass tuft mesh + 1 wildflower cluster mesh).
 * - Zero per-frame heap allocations inside `cloudShadowController.update(...)`.
 * - Deterministic `.dispose()` cleanup for all geometries and materials.
 */

import * as THREE from 'three';
import {
  applyLivingWindShaderToMaterial,
  disposeLivingWindMaterial,
  type LivingWindController,
  type ScalarUniformRef,
} from './livingWindShader';

export type MeadowQualityTier = 'low' | 'medium' | 'high';

export const HIGH_MEADOW_GRASS_CAP = 1200 as const;
export const HIGH_MEADOW_FLOWER_CAP = 440 as const;
export const CLOUD_SHADOW_CACHE_VERSION = 'w6v1' as const;

export interface MeadowInstanceCaps {
  readonly enabled: boolean;
  readonly tier: MeadowQualityTier;
  readonly grassCount: number;
  readonly flowerCount: number;
}

export interface MeadowExclusionCircle {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface MeadowInstanceTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly rotationY: number;
  readonly colorHex: string;
}

export interface MeadowPlacementOptions {
  readonly seedKey?: string | number | null;
  readonly graphicsQuality?: string | null;
  readonly isLowSafeMode?: boolean;
  readonly isHellMode?: boolean;
  readonly isIranShahr?: boolean;
  readonly isTownHallLv1?: boolean;
  readonly biomeTheme?: string | null;
  readonly worldSize?: number;
  readonly waterLevel?: number;
  readonly snowLineY?: number;
  readonly playerVillageX?: number;
  readonly playerVillageZ?: number;
  readonly villageClearRadius?: number;
  readonly exclusionCircles?: ReadonlyArray<MeadowExclusionCircle>;
  readonly getGroundY: (x: number, z: number) => number;
  readonly isOnRoad?: (x: number, z: number) => boolean;
  readonly isInRiver?: (x: number, z: number) => boolean;
  readonly getForestAffinity?: (x: number, z: number) => number;
}

export interface MeadowScatterResult {
  readonly caps: MeadowInstanceCaps;
  readonly grass: MeadowInstanceTransform[];
  readonly flowers: MeadowInstanceTransform[];
}

export interface MeadowResourceBundle {
  readonly grassGeometry: THREE.BufferGeometry;
  readonly flowerGeometry: THREE.BufferGeometry;
  readonly grassMaterial: THREE.MeshStandardMaterial;
  readonly flowerMaterial: THREE.MeshStandardMaterial;
  readonly dispose: () => void;
}

export interface CloudShadowSharedUniforms {
  readonly uCloudShadowTime: ScalarUniformRef;
  readonly uCloudShadowOpacity: ScalarUniformRef;
  readonly uCloudShadowScale: ScalarUniformRef;
  readonly uCloudShadowDirX: ScalarUniformRef;
  readonly uCloudShadowDirZ: ScalarUniformRef;
}

export interface CloudShadowUpdateOptions {
  readonly elapsedSeconds?: number;
  readonly dtSeconds?: number;
  readonly nightIntensity?: number;
  readonly twilightPeak?: number;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly graphicsQuality?: string | null;
  readonly isLowSafeMode?: boolean;
  readonly speedMultiplier?: number;
  readonly dirX?: number;
  readonly dirZ?: number;
}

export interface CloudShadowController {
  readonly uniforms: CloudShadowSharedUniforms;
  getTime: () => number;
  getOpacity: () => number;
  update: (options: CloudShadowUpdateOptions) => void;
  reset: () => void;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function deterministicRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Adaptive caps for stylized meadow grass and wildflowers:
 * - `low` or Auto-Lite / Hell mode: completely disabled (0 instances)
 * - `medium`: 50% of high
 * - `high`: full stylized meadow
 */
export function resolveMeadowInstanceCaps(
  graphicsQuality: string | null | undefined,
  isLowSafeMode?: boolean,
  isHellMode?: boolean,
): MeadowInstanceCaps {
  if (isHellMode === true || isLowSafeMode === true || graphicsQuality === 'low') {
    return {
      enabled: false,
      tier: 'low',
      grassCount: 0,
      flowerCount: 0,
    };
  }
  if (graphicsQuality === 'medium') {
    return {
      enabled: true,
      tier: 'medium',
      grassCount: Math.floor(HIGH_MEADOW_GRASS_CAP * 0.5),
      flowerCount: Math.floor(HIGH_MEADOW_FLOWER_CAP * 0.5),
    };
  }
  return {
    enabled: true,
    tier: 'high',
    grassCount: HIGH_MEADOW_GRASS_CAP,
    flowerCount: HIGH_MEADOW_FLOWER_CAP,
  };
}

function resolveMeadowPalettes(
  biomeTheme: string | null | undefined,
  isIranShahr: boolean,
): { grass: ReadonlyArray<string>; flowers: ReadonlyArray<string> } {
  if (isIranShahr) {
    // پالت فیروزه‌ای و طلایی ایران‌شهر (زعفران، فیروزه، عاج و سبزینه سرو)
    return {
      grass: ['#4f9a49', '#67a846', '#7cb352', '#a8b048', '#3f8c56'],
      flowers: ['#e8b93c', '#21bdb8', '#f5e8bc', '#f0933b', '#38d2cf'],
    };
  }
  switch (biomeTheme) {
    case 'arctic':
      return {
        grass: ['#6b9484', '#7ea395', '#8fb1a4', '#97b59e'],
        flowers: ['#dbeafe', '#bae6fd', '#e0e7ff', '#fef3c7'],
      };
    case 'desert':
      return {
        grass: ['#929f46', '#a8a84a', '#7c9a45', '#b9a653'],
        flowers: ['#f6bd42', '#fb923c', '#fef08a', '#2dd4bf'],
      };
    case 'volcanic':
      return {
        grass: ['#68783e', '#7a813d', '#586936', '#8d8442'],
        flowers: ['#fb923c', '#facc15', '#fda4af', '#fef08a'],
      };
    case 'oceanic':
      return {
        grass: ['#3fa364', '#50b56d', '#6bc467', '#2fa17e'],
        flowers: ['#fef08a', '#7dd3fc', '#f9a8d4', '#f8fafc'],
      };
    default:
      return {
        grass: ['#4ea043', '#64b047', '#7ac04f', '#89be46', '#3d8e4b'],
        flowers: ['#facc15', '#f9a8d4', '#ffffff', '#60a5fa', '#fb923c'],
      };
  }
}

/**
 * Generates deterministic, biome-aware meadow grass tuft and wildflower transforms
 * strictly above water level, below the snow line, and outside settlements/Lv.1 serenity halo.
 */
export function generateMeadowAndWildflowerTransforms(
  options: MeadowPlacementOptions,
): MeadowScatterResult {
  const caps = resolveMeadowInstanceCaps(
    options.graphicsQuality,
    options.isLowSafeMode,
    options.isHellMode,
  );
  if (!caps.enabled || typeof options.getGroundY !== 'function') {
    return { caps, grass: [], flowers: [] };
  }

  const worldSize = clampFinite(options.worldSize, 200, 6000, 2400);
  const spread = worldSize * 0.84;
  const waterLevel = clampFinite(options.waterLevel, -200, 200, -8.5);
  const snowLineY = clampFinite(options.snowLineY, waterLevel + 10, 400, 56);
  const villageX = clampFinite(options.playerVillageX, -worldSize, worldSize, 0);
  const villageZ = clampFinite(options.playerVillageZ, -worldSize, worldSize, 260);
  // Respect Lv.1 serenity halo so no tall clutter encroaches on starter camp
  const baseVillageClear = clampFinite(options.villageClearRadius, 80, 600, 285);
  const villageClearRadius = options.isTownHallLv1
    ? Math.max(baseVillageClear, 310)
    : baseVillageClear;
  const minGroundY = waterLevel + 1.8;
  const maxGroundY = snowLineY - 8.0;

  const seedBase =
    typeof options.seedKey === 'number' && Number.isFinite(options.seedKey)
      ? Math.abs(Math.floor(options.seedKey)) + 17
      : hashString(String(options.seedKey ?? 'takvin-meadow'));

  const palettes = resolveMeadowPalettes(options.biomeTheme, Boolean(options.isIranShahr));
  const exclusions = options.exclusionCircles ?? [];
  const grass: MeadowInstanceTransform[] = [];
  const flowers: MeadowInstanceTransform[] = [];

  const maxAttempts = (caps.grassCount + caps.flowerCount) * 6;
  const innerBiasRing = villageClearRadius + 18;
  const outerBiasRing = villageClearRadius + 290;

  for (let i = 0; i < maxAttempts; i += 1) {
    if (grass.length >= caps.grassCount && flowers.length >= caps.flowerCount) break;

    const rSeed = seedBase + i * 19;
    let x: number;
    let z: number;

    // 58% clustered organically around the fertile village outskirts; 42% world plains
    if (i % 12 < 7) {
      const angle = deterministicRand(rSeed + 1) * Math.PI * 2;
      const tRing = deterministicRand(rSeed + 3);
      const radius = innerBiasRing + (outerBiasRing - innerBiasRing) * Math.sqrt(tRing);
      x = villageX + Math.cos(angle) * radius;
      z = villageZ + Math.sin(angle) * radius;
    } else {
      x = (deterministicRand(rSeed + 5) - 0.5) * spread;
      z = (deterministicRand(rSeed + 7) - 0.5) * spread;
    }

    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;

    // Respect village & Lv.1 serenity halo
    if (Math.hypot(x - villageX, z - villageZ) < villageClearRadius) continue;

    // Check explicit building / landmark / rival city exclusions
    let excluded = false;
    for (let e = 0; e < exclusions.length; e += 1) {
      const ex = exclusions[e];
      if (!ex || !Number.isFinite(ex.x) || !Number.isFinite(ex.z) || !Number.isFinite(ex.radius)) {
        continue;
      }
      if (Math.hypot(x - ex.x, z - ex.z) < ex.radius) {
        excluded = true;
        break;
      }
    }
    if (excluded) continue;

    if (options.isOnRoad && options.isOnRoad(x, z)) continue;
    if (options.isInRiver && options.isInRiver(x, z)) continue;

    const rawY = options.getGroundY(x, z);
    if (!Number.isFinite(rawY) || rawY < minGroundY || rawY > maxGroundY) continue;

    if (options.getForestAffinity) {
      const aff = options.getForestAffinity(x, z);
      if (Number.isFinite(aff) && aff < 0.14) continue;
    }

    const yaw = deterministicRand(rSeed + 11) * Math.PI * 2;
    const baseScale = 1.45 + deterministicRand(rSeed + 13) * 1.45;
    const wantsFlower =
      flowers.length < caps.flowerCount &&
      (grass.length >= caps.grassCount || deterministicRand(rSeed + 17) < 0.27);

    if (wantsFlower) {
      const fScale = baseScale * (0.92 + deterministicRand(rSeed + 23) * 0.35);
      flowers.push({
        x,
        y: rawY - 0.06,
        z,
        scaleX: fScale,
        scaleY: fScale * (0.85 + deterministicRand(rSeed + 29) * 0.4),
        scaleZ: fScale,
        rotationY: yaw,
        colorHex: palettes.flowers[i % palettes.flowers.length],
      });
    } else if (grass.length < caps.grassCount) {
      grass.push({
        x,
        y: rawY - 0.08,
        z,
        scaleX: baseScale * (0.9 + deterministicRand(rSeed + 31) * 0.45),
        scaleY: baseScale * (0.78 + deterministicRand(rSeed + 37) * 0.65),
        scaleZ: baseScale * (0.9 + deterministicRand(rSeed + 41) * 0.45),
        rotationY: yaw,
        colorHex: palettes.grass[i % palettes.grass.length],
      });
    }
  }

  return { caps, grass, flowers };
}

/**
 * Builds an ultra-low-poly 3-crossed-blade stylized grass tuft geometry pivoted at `y = 0`
 * so the Living Wind vertex shader anchors roots rigidly and sways tips naturally.
 */
export function createStylizedGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];

  const pushBlade = (angleRad: number, lean: number, height: number, halfWidth: number) => {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const px = -sin * halfWidth;
    const pz = cos * halfWidth;
    const tipX = cos * lean;
    const tipZ = sin * lean;

    // Front triangle face (pivoted at y=0, tip at y=height)
    positions.push(
      -px, 0, -pz,
      px, 0, pz,
      tipX, height, tipZ,
    );
    const nx = cos * 0.25;
    const ny = 0.94;
    const nz = sin * 0.25;
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };

  // 3 outward-leaning crossed low-poly blades (only 3 triangles per tuft!)
  pushBlade(0.0, 0.26, 1.0, 0.28);
  pushBlade((Math.PI * 2) / 3, 0.3, 0.88, 0.26);
  pushBlade((Math.PI * 4) / 3, 0.24, 0.94, 0.25);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds an ultra-low-poly wildflower cluster (tiny vertical stem + cupped blossom crown)
 * pivoted at `y = 0` for clean wind bending.
 */
export function createWildflowerClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];

  const addTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };

  const addBloom = (ox: number, oz: number, stemH: number, petalR: number) => {
    // 2 thin stem fins crossing at base -> bloom head
    addTri(ox - 0.05, 0, oz, ox + 0.05, 0, oz, ox, stemH, oz, 0, 0.3, 0.95);
    addTri(ox, 0, oz - 0.05, ox, 0, oz + 0.05, ox, stemH, oz, 0.95, 0.3, 0);

    // 4 stylized cupped diamond petals around stem tip
    for (let p = 0; p < 4; p += 1) {
      const a0 = (p * Math.PI) / 2;
      const a1 = a0 + 0.65;
      const a2 = a0 - 0.65;
      const tx = ox + Math.cos(a0) * petalR;
      const tz = oz + Math.sin(a0) * petalR;
      const lx = ox + Math.cos(a1) * petalR * 0.48;
      const lz = oz + Math.sin(a1) * petalR * 0.48;
      const rx = ox + Math.cos(a2) * petalR * 0.48;
      const rz = oz + Math.sin(a2) * petalR * 0.48;
      addTri(
        ox, stemH * 0.96, oz,
        lx, stemH + 0.08, lz,
        tx, stemH + 0.14, tz,
        0, 1, 0,
      );
      addTri(
        ox, stemH * 0.96, oz,
        tx, stemH + 0.14, tz,
        rx, stemH + 0.08, rz,
        0, 1, 0,
      );
    }
  };

  // Two tiny companion blossoms per cluster for lush stylized read
  addBloom(-0.18, 0.1, 0.96, 0.32);
  addBloom(0.22, -0.14, 0.78, 0.27);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates grass and wildflower geometries + PBR materials wired directly into `livingWindShader`.
 * Always call `bundle.dispose()` on unmount.
 */
export function createMeadowResourceBundle(
  windController: LivingWindController,
  options?: { windEnabled?: boolean },
): MeadowResourceBundle {
  const windEnabled = options?.windEnabled !== false;
  const grassGeometry = createStylizedGrassTuftGeometry();
  const flowerGeometry = createWildflowerClusterGeometry();

  const grassMaterial = applyLivingWindShaderToMaterial(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
    windController,
    {
      mode: 'grass',
      enabled: windEnabled,
      baseOffset: 0.0,
      topOffset: 1.0,
      amplitude: 0.22,
    },
  );

  const flowerMaterial = applyLivingWindShaderToMaterial(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.74,
      metalness: 0.02,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
    windController,
    {
      mode: 'grass',
      enabled: windEnabled,
      baseOffset: 0.0,
      topOffset: 1.0,
      amplitude: 0.26,
    },
  );

  let disposed = false;
  return {
    grassGeometry,
    flowerGeometry,
    grassMaterial,
    flowerMaterial,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      grassGeometry.dispose();
      flowerGeometry.dispose();
      disposeLivingWindMaterial(grassMaterial);
      disposeLivingWindMaterial(flowerMaterial);
    },
  };
}

/**
 * Computes soft drifting cloud shadow opacity for terrain and water.
 * Automatically fades to 0 at night, underwater, in hell mode, orbital space, or low/Auto-Lite.
 */
export function computeCloudShadowOpacity(options: {
  nightIntensity?: number;
  twilightPeak?: number;
  isHellMode?: boolean;
  isUnderwater?: boolean;
  isOrbitalSpace?: boolean;
  graphicsQuality?: string | null;
  isLowSafeMode?: boolean;
}): number {
  if (
    options.isHellMode ||
    options.isUnderwater ||
    options.isOrbitalSpace ||
    options.isLowSafeMode ||
    options.graphicsQuality === 'low'
  ) {
    return 0;
  }
  const night = clampFinite(options.nightIntensity, 0, 1, 0);
  const twilight = clampFinite(options.twilightPeak, 0, 1, 0);
  const dayVisibility = Math.max(0, 1 - night * 1.15);
  if (dayVisibility <= 0.001) return 0;

  const qualityScale = options.graphicsQuality === 'medium' ? 0.78 : 1.0;
  const twilightSoften = 1 - twilight * 0.28;
  return clampFinite(0.26 * dayVisibility * twilightSoften * qualityScale, 0, 0.34, 0);
}

/**
 * Zero-allocation controller managing shared scalar uniforms for soft drifting cloud shadows
 * on both terrain (`onBeforeCompile`) and stylized water (`ShaderMaterial`).
 */
export function createCloudShadowController(): CloudShadowController {
  const uCloudShadowTime: ScalarUniformRef = { value: 0 };
  const uCloudShadowOpacity: ScalarUniformRef = { value: 0.24 };
  const uCloudShadowScale: ScalarUniformRef = { value: 0.0046 };
  const uCloudShadowDirX: ScalarUniformRef = { value: 0.84 };
  const uCloudShadowDirZ: ScalarUniformRef = { value: 0.54 };

  const uniforms: CloudShadowSharedUniforms = {
    uCloudShadowTime,
    uCloudShadowOpacity,
    uCloudShadowScale,
    uCloudShadowDirX,
    uCloudShadowDirZ,
  };

  return {
    uniforms,
    getTime: () => uCloudShadowTime.value,
    getOpacity: () => uCloudShadowOpacity.value,
    update: (options: CloudShadowUpdateOptions) => {
      if (options.dirX !== undefined && options.dirZ !== undefined) {
        const dx = clampFinite(options.dirX, -100, 100, 0.84);
        const dz = clampFinite(options.dirZ, -100, 100, 0.54);
        const len = Math.hypot(dx, dz);
        if (len > 0.0001 && Number.isFinite(len)) {
          uCloudShadowDirX.value = dx / len;
          uCloudShadowDirZ.value = dz / len;
        }
      }

      const targetOpacity = computeCloudShadowOpacity(options);
      uCloudShadowOpacity.value = targetOpacity;

      // Freeze cloud shadow drift strictly when `prefersReducedMotion` is true
      if (options.prefersReducedMotion) return;

      const speed = clampFinite(options.speedMultiplier, 0, 4, 1);
      if (typeof options.dtSeconds === 'number' && Number.isFinite(options.dtSeconds)) {
        const safeDt = clampFinite(options.dtSeconds, 0, 0.1, 0);
        uCloudShadowTime.value += safeDt * speed;
      } else if (
        typeof options.elapsedSeconds === 'number' &&
        Number.isFinite(options.elapsedSeconds)
      ) {
        uCloudShadowTime.value = Math.max(0, options.elapsedSeconds * speed);
      }
    },
    reset: () => {
      uCloudShadowTime.value = 0;
      uCloudShadowOpacity.value = 0.24;
      uCloudShadowScale.value = 0.0046;
      uCloudShadowDirX.value = 0.84;
      uCloudShadowDirZ.value = 0.54;
    },
  };
}

/**
 * Pure GLSL uniform declarations for soft drifting cloud shadows.
 */
export const CLOUD_SHADOW_GLSL_UNIFORMS = /* glsl */ `
uniform float uCloudShadowTime;
uniform float uCloudShadowOpacity;
uniform float uCloudShadowScale;
uniform float uCloudShadowDirX;
uniform float uCloudShadowDirZ;`;

/**
 * Pure GLSL cloud shadow darkening factor evaluated cheaply from world XZ coordinates.
 * Requires zero texture fetches and zero extra Draw Calls.
 */
export function buildCloudShadowFragmentGlsl(worldXZExpr: string, colorTargetExpr: string): string {
  return /* glsl */ `
if (uCloudShadowOpacity > 0.002) {
  vec2 csDrift = vec2(uCloudShadowDirX, uCloudShadowDirZ) * (uCloudShadowTime * 11.5);
  vec2 csUv = (${worldXZExpr} - csDrift) * uCloudShadowScale;
  float csA = sin(csUv.x * 2.1 + sin(csUv.y * 1.4)) * cos(csUv.y * 1.9 - csUv.x * 0.65);
  float csB = sin(csUv.x * 4.3 - csUv.y * 3.1 + 1.2) * 0.42;
  float csMask = smoothstep(0.24, 0.78, csA * 0.72 + csB * 0.48 + 0.16);
  ${colorTargetExpr} *= (1.0 - csMask * uCloudShadowOpacity);
}`;
}

/**
 * Disposes an InstancedMesh pair safely if mounted manually.
 */
export function disposeMeadowInstancedMesh(mesh: THREE.InstancedMesh | null | undefined): void {
  if (!mesh) return;
  mesh.count = 0;
  if (mesh.geometry && !mesh.geometry.userData?.sharedResource) {
    mesh.geometry.dispose();
  }
  const mat = mesh.material;
  if (Array.isArray(mat)) {
    for (let i = 0; i < mat.length; i += 1) {
      if (!mat[i]?.userData?.sharedResource) mat[i]?.dispose();
    }
  } else if (mat && !mat.userData?.sharedResource) {
    mat.dispose();
  }
}

export interface GodRaysRuntimeRef {
  sunWorldX: number;
  sunWorldY: number;
  sunWorldZ: number;
  exposure: number;
  colorHex: string;
  visible: boolean;
}

export interface GodRaysExposureInput {
  readonly sunElevationSin?: number;
  readonly rawNight?: number;
  readonly twilightPeak?: number;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
  readonly prefersReducedMotion?: boolean;
}

/**
 * Pure volumetric sun ray exposure curve shared with lazy `PlanetPostProcessing`.
 * Strictly returns `0` at night, underwater, in hell mode, orbital space,
 * below the horizon, or when `prefersReducedMotion` is enabled.
 */
export function computeGodRaysExposure(input: GodRaysExposureInput): number {
  if (
    input.isHellMode ||
    input.isUnderwater ||
    input.isOrbitalSpace ||
    input.prefersReducedMotion
  ) {
    return 0;
  }
  const elev = clampFinite(input.sunElevationSin, -1, 1, 0);
  if (elev <= 0.01) return 0;

  const night = clampFinite(input.rawNight, 0, 1, 0);
  const twilight = clampFinite(input.twilightPeak, 0, 1, 0);
  const horizonFade = Math.min(1, Math.max(0, (elev - 0.01) / 0.14));
  const dayMask = Math.max(0, 1 - night * 1.15);
  return clampFinite((0.16 + twilight * 0.18) * horizonFade * dayMask, 0, 0.36, 0);
}

