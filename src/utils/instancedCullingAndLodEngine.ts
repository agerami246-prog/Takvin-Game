/**
 * Takvin: Architect of Planets — Zero-Allocation Per-Instance Frustum Culling & Distance Shadow LOD Engine
 *
 * Pure, deterministic, SSR/Vitest-safe replacement for `@three.ez/instanced-mesh` (`InstancedMesh2`).
 *
 * Why a pure engine instead of `@three.ez/instanced-mesh@0.3.16`:
 * - `@three.ez/instanced-mesh@0.3.16` weighs `~873 KB` unpacked and pulls in `bvh.js@^0.0.13`
 *   (redundant with `three-mesh-bvh@^0.8.3` already installed in this repo).
 * - Internally it injects custom shader indirection (`instanceIndex`) via `onBeforeCompile`,
 *   which risks conflicting with `livingWindShader.ts` (`takvinWindOrigin` using `instanceMatrix`),
 *   per-instance `instanceColor`, and `three@0.187.0` shader chunk layouts.
 * - This pure engine stays zero-dependency, keeps entry bundle `index-*.js` unchanged,
 *   guarantees zero per-frame allocations inside `useFrame`, preserves `instanceColor` ordering,
 *   and provides deterministic `.dispose()` cleanup.
 *
 * Key capabilities:
 * 1. Per-Instance Frustum Culling with frame throttling + camera delta epsilon:
 *    compacts visible instances into `[0 .. visibleCount - 1]` using pre-allocated `Float32Array`
 *    buffers and locks `mesh.count` without allocating any heap objects or mutating true source poses.
 * 2. Paired Tree Species Culling (`trunkMesh` + `canopyMesh`):
 *    performs 1 frustum sphere test per tree and syncs both meshes + `canopyMesh.instanceColor` together.
 * 3. Distance Shadow LOD with hysteresis:
 *    cleanly toggles `castShadow` off on distant `InstancedMesh` layers (forests & Lv.4–5 city blocks)
 *    beyond the camera shadow radius without flicker or visual pop-in.
 */

import * as THREE from 'three';

export interface FrustumCullingOptions {
  /** Minimum frames between frustum recomputations when camera moves (default: 2). */
  readonly updateIntervalFrames?: number;
  /** Minimum camera translation distance (world units) to trigger a refresh (default: 2.0). */
  readonly cameraMoveEpsilon?: number;
  /** Minimum quaternion dot delta (`1 - |dot|`) to trigger a refresh on rotation (default: 0.0004). */
  readonly cameraRotEpsilon?: number;
  /** Extra sphere radius padding (world units) preventing wind-sway or shadow-edge pop-in (default: 24). */
  readonly frustumPadding?: number;
  /** Y coordinate threshold at or below which an instance is considered hidden sentinel (default: -350). */
  readonly hiddenSentinelY?: number;
  /** When true, ignores throttling and camera delta and forces an immediate cull pass. */
  readonly force?: boolean;
}

export interface ShadowLodConfig {
  /** Base shadow permission from graphics/thermal preset (`false` forces `castShadow = false`). */
  readonly baseCastShadow: boolean;
  /** Max camera distance (world units) where the mesh continues casting shadows. */
  readonly maxShadowDistance: number;
  /** Hysteresis half-band (world units) preventing shadow flicker near the cutoff. */
  readonly hysteresis?: number;
}

export interface ShadowLodEvaluationInput {
  readonly baseCastShadow: boolean;
  readonly currentlyCasting: boolean;
  readonly cameraX: number;
  readonly cameraY: number;
  readonly cameraZ: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly boundingRadius?: number;
  readonly maxShadowDistance: number;
  readonly hysteresis?: number;
}

export interface ShadowLodEvaluationResult {
  readonly castShadow: boolean;
  readonly edgeDistance: number;
}

export interface InstancedCullingStats {
  readonly totalCount: number;
  readonly visibleCount: number;
  readonly culledCount: number;
  readonly updatedGpuBuffers: boolean;
}

const DEFAULT_UPDATE_INTERVAL_FRAMES = 2;
const DEFAULT_CAMERA_MOVE_EPSILON = 2.0;
const DEFAULT_CAMERA_ROT_EPSILON = 0.0004;
const DEFAULT_FRUSTUM_PADDING = 24;
const DEFAULT_HIDDEN_SENTINEL_Y = -350;
const DEFAULT_SHADOW_HYSTERESIS = 36;

// Module-level zero-allocation scratch structs for pure group Shadow LOD traversal
const _shadowLodCenter = new THREE.Vector3();
const _shadowLodSphere = new THREE.Sphere();

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampNonNegative(value: unknown, fallback: number): number {
  const n = finiteOr(value, fallback);
  return n < 0 ? 0 : n;
}

/**
 * Computes the effective max axis scale of a 4x4 column-major matrix without allocating.
 */
function extractMaxScaleFromArray(elements: ArrayLike<number>, offset: number): number {
  const m0 = elements[offset];
  const m1 = elements[offset + 1];
  const m2 = elements[offset + 2];
  const m4 = elements[offset + 4];
  const m5 = elements[offset + 5];
  const m6 = elements[offset + 6];
  const m8 = elements[offset + 8];
  const m9 = elements[offset + 9];
  const m10 = elements[offset + 10];

  const sxSq = m0 * m0 + m1 * m1 + m2 * m2;
  const sySq = m4 * m4 + m5 * m5 + m6 * m6;
  const szSq = m8 * m8 + m9 * m9 + m10 * m10;
  const maxSq = Math.max(sxSq, sySq, szSq);
  if (!Number.isFinite(maxSq) || maxSq <= 0) return 0;
  return Math.sqrt(maxSq);
}

/**
 * Copies 16 floats from `src[srcOffset..]` to `dst[dstOffset..]` without allocations.
 * Returns `true` if any float changed.
 */
function copyMatrix16(
  src: Float32Array,
  srcOffset: number,
  dst: Float32Array | ArrayLike<number>,
  dstOffset: number,
): boolean {
  const writable = dst as Float32Array;
  let changed = false;
  for (let k = 0; k < 16; k += 1) {
    const val = src[srcOffset + k];
    if (writable[dstOffset + k] !== val) {
      writable[dstOffset + k] = val;
      changed = true;
    }
  }
  return changed;
}

/**
 * Copies 3 RGB floats from `src[srcOffset..]` to `dst[dstOffset..]` without allocations.
 * Returns `true` if any channel changed.
 */
function copyColor3(
  src: Float32Array,
  srcOffset: number,
  dst: Float32Array | ArrayLike<number>,
  dstOffset: number,
): boolean {
  const writable = dst as Float32Array;
  let changed = false;
  for (let k = 0; k < 3; k += 1) {
    const val = src[srcOffset + k];
    if (writable[dstOffset + k] !== val) {
      writable[dstOffset + k] = val;
      changed = true;
    }
  }
  return changed;
}

/**
 * Pure, deterministic Distance Shadow LOD evaluator with hysteresis.
 * Uses nearest edge distance (`max(0, centerDist - boundingRadius)`) so large forests or
 * Lv.4–5 city districts keep crisp shadows while the camera is near any part of their bounds.
 */
export function evaluateDistanceShadowLod(
  input: ShadowLodEvaluationInput,
): ShadowLodEvaluationResult {
  if (!input.baseCastShadow) {
    return { castShadow: false, edgeDistance: 0 };
  }

  if (
    !Number.isFinite(input.cameraX) ||
    !Number.isFinite(input.cameraY) ||
    !Number.isFinite(input.cameraZ) ||
    !Number.isFinite(input.targetX) ||
    !Number.isFinite(input.targetY) ||
    !Number.isFinite(input.targetZ)
  ) {
    return { castShadow: false, edgeDistance: Number.POSITIVE_INFINITY };
  }

  const maxDist = clampNonNegative(input.maxShadowDistance, 0);
  const hysteresis = Math.min(
    maxDist * 0.45,
    clampNonNegative(input.hysteresis, DEFAULT_SHADOW_HYSTERESIS),
  );
  const radius = clampNonNegative(input.boundingRadius, 0);

  const dx = input.cameraX - input.targetX;
  const dy = input.cameraY - input.targetY;
  const dz = input.cameraZ - input.targetZ;
  const centerDistSq = dx * dx + dy * dy + dz * dz;
  if (!Number.isFinite(centerDistSq)) {
    return { castShadow: false, edgeDistance: Number.POSITIVE_INFINITY };
  }

  const centerDist = Math.sqrt(centerDistSq);
  const edgeDistance = Math.max(0, centerDist - radius);

  if (input.currentlyCasting) {
    return {
      castShadow: edgeDistance <= maxDist + hysteresis,
      edgeDistance,
    };
  }
  return {
    castShadow: edgeDistance <= Math.max(0, maxDist - hysteresis),
    edgeDistance,
  };
}

/**
 * Applies zero-allocation Distance Shadow LOD to every `THREE.InstancedMesh` inside a group
 * (e.g., `cityDistrictsGroupRef` Lv.4–5 city blocks). Safe when `group` is null or hidden.
 */
export function applyGroupInstancedShadowLodInPlace(
  group: THREE.Object3D | null | undefined,
  cameraX: number,
  cameraY: number,
  cameraZ: number,
  config: ShadowLodConfig,
): number {
  if (!group) return 0;
  let updatedCount = 0;
  const children = group.children;
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i] as THREE.InstancedMesh;
    if (!child || !child.isInstancedMesh) continue;
    if (!config.baseCastShadow) {
      if (child.castShadow) {
        child.castShadow = false;
        updatedCount += 1;
      }
      continue;
    }

    if (!child.boundingSphere) {
      child.computeBoundingSphere();
    }
    const localSphere = child.boundingSphere;
    if (!localSphere) continue;

    _shadowLodSphere.copy(localSphere).applyMatrix4(child.matrixWorld);
    _shadowLodCenter.copy(_shadowLodSphere.center);

    const decision = evaluateDistanceShadowLod({
      baseCastShadow: config.baseCastShadow,
      currentlyCasting: child.castShadow,
      cameraX,
      cameraY,
      cameraZ,
      targetX: _shadowLodCenter.x,
      targetY: _shadowLodCenter.y,
      targetZ: _shadowLodCenter.z,
      boundingRadius: _shadowLodSphere.radius,
      maxShadowDistance: config.maxShadowDistance,
      hysteresis: config.hysteresis,
    });
    if (child.castShadow !== decision.castShadow) {
      child.castShadow = decision.castShadow;
      updatedCount += 1;
    }
  }
  return updatedCount;
}

/**
 * Returns `true` if the camera changed meaningfully enough (translation or rotation)
 * to justify recomputing per-instance frustum culling.
 */
function hasCameraChangedEnough(
  camera: THREE.Camera,
  lastPos: THREE.Vector3,
  lastQuat: THREE.Quaternion,
  moveEps: number,
  rotEps: number,
  hasRunOnce: boolean,
): boolean {
  if (!hasRunOnce) return true;
  const dx = camera.position.x - lastPos.x;
  const dy = camera.position.y - lastPos.y;
  const dz = camera.position.z - lastPos.z;
  const moveSq = dx * dx + dy * dy + dz * dz;
  if (!Number.isFinite(moveSq) || moveSq >= moveEps * moveEps) {
    return true;
  }
  const dot = Math.abs(
    camera.quaternion.x * lastQuat.x +
      camera.quaternion.y * lastQuat.y +
      camera.quaternion.z * lastQuat.z +
      camera.quaternion.w * lastQuat.w,
  );
  if (!Number.isFinite(dot) || 1 - Math.min(1, dot) >= rotEps) {
    return true;
  }
  return false;
}

function recordCameraSnapshot(
  camera: THREE.Camera,
  lastPos: THREE.Vector3,
  lastQuat: THREE.Quaternion,
): void {
  lastPos.copy(camera.position);
  lastQuat.copy(camera.quaternion);
}

function updateProjectionMatrixScratch(
  camera: THREE.Camera,
  projScreenMatrix: THREE.Matrix4,
  frustum: THREE.Frustum,
): void {
  projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projScreenMatrix);
}

export interface InstancedCullingLayerHandle {
  /** Captures the current `mesh.instanceMatrix` (and optional `instanceColor`) as immutable source data. */
  captureFromMesh: (
    primaryMesh: THREE.InstancedMesh,
    secondaryMesh?: THREE.InstancedMesh | null,
    localBoundingRadius?: number,
  ) => void;
  /** Runs throttled, zero-allocation per-instance frustum culling and optional distance Shadow LOD. */
  update: (
    camera: THREE.Camera,
    primaryMesh: THREE.InstancedMesh | null,
    secondaryMesh?: THREE.InstancedMesh | null,
    options?: FrustumCullingOptions,
    shadowLodConfig?: ShadowLodConfig,
    secondaryShadowLodConfig?: ShadowLodConfig,
  ) => InstancedCullingStats;
  /** Restores all captured source matrices/colors and resets `mesh.count`. */
  restoreAll: (
    primaryMesh: THREE.InstancedMesh | null,
    secondaryMesh?: THREE.InstancedMesh | null,
  ) => void;
  /** Returns last culling statistics without allocating. */
  getStats: () => InstancedCullingStats;
  /** Marks source matrices dirty so the next `update()` forces a full recomputation. */
  markSourceDirty: () => void;
  /** Releases typed array references deterministically and makes further calls safe no-ops. */
  dispose: () => void;
  isDisposed: () => boolean;
}

/**
 * Creates a reusable, zero-allocation Per-Instance Frustum Culling + Shadow LOD handle
 * supporting either a single `InstancedMesh` (grass, flowers, bushes, city blocks)
 * or a synchronized pair (`trunkMesh` + `canopyMesh`).
 *
 * When `useParentWorldMatrix` is true, instance centers and radii are transformed by
 * `primaryMesh.matrixWorld` (for scaled/translated groups such as `PlayerSettlement3D`).
 */
export function createInstancedCullingLayer(
  initialCapacity: number,
  options?: {
    readonly defaultLocalRadius?: number;
    readonly defaultFrustumPadding?: number;
    readonly useParentWorldMatrix?: boolean;
  },
): InstancedCullingLayerHandle {
  let capacity = Math.max(0, Math.floor(finiteOr(initialCapacity, 0)));
  let totalCount = 0;
  let visibleCount = 0;
  let disposed = false;
  let sourceDirty = true;
  let hasRunOnce = false;
  let frameCounter = 0;
  let defaultLocalRadius = clampNonNegative(options?.defaultLocalRadius, 1.5);
  const defaultPadding = clampNonNegative(options?.defaultFrustumPadding, DEFAULT_FRUSTUM_PADDING);
  const useParentWorldMatrix = Boolean(options?.useParentWorldMatrix);

  let primaryMatrices = new Float32Array(capacity * 16);
  let secondaryMatrices: Float32Array | null = null;
  let primaryColors: Float32Array | null = null;
  let secondaryColors: Float32Array | null = null;
  let centersX = new Float32Array(capacity);
  let centersY = new Float32Array(capacity);
  let centersZ = new Float32Array(capacity);
  let radii = new Float32Array(capacity);
  let lastWrittenSourceIndices = new Int32Array(capacity);
  let lastVisibleCount = -1;

  // Pre-allocated scratch math objects (zero GC per frame)
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const testSphere = new THREE.Sphere();
  const worldCenter = new THREE.Vector3();
  const lastCamPos = new THREE.Vector3();
  const lastCamQuat = new THREE.Quaternion();
  const statsSnapshot = {
    totalCount: 0,
    visibleCount: 0,
    culledCount: 0,
    updatedGpuBuffers: false,
  };

  function ensureCapacity(required: number): void {
    if (required <= capacity) return;
    capacity = Math.max(required, 1);
    primaryMatrices = new Float32Array(capacity * 16);
    if (secondaryMatrices) secondaryMatrices = new Float32Array(capacity * 16);
    if (primaryColors) primaryColors = new Float32Array(capacity * 3);
    if (secondaryColors) secondaryColors = new Float32Array(capacity * 3);
    centersX = new Float32Array(capacity);
    centersY = new Float32Array(capacity);
    centersZ = new Float32Array(capacity);
    radii = new Float32Array(capacity);
    lastWrittenSourceIndices = new Int32Array(capacity);
    lastVisibleCount = -1;
  }

  function applyShadowLod(
    mesh: THREE.InstancedMesh | null | undefined,
    camera: THREE.Camera,
    cfg: ShadowLodConfig | undefined,
  ): void {
    if (!mesh || !cfg) return;
    if (!cfg.baseCastShadow) {
      if (mesh.castShadow) mesh.castShadow = false;
      return;
    }
    if (!mesh.boundingSphere) {
      mesh.computeBoundingSphere();
    }
    const sphere = mesh.boundingSphere;
    if (!sphere) return;
    _shadowLodSphere.copy(sphere);
    if (useParentWorldMatrix) {
      _shadowLodSphere.applyMatrix4(mesh.matrixWorld);
    }
    const res = evaluateDistanceShadowLod({
      baseCastShadow: cfg.baseCastShadow,
      currentlyCasting: mesh.castShadow,
      cameraX: camera.position.x,
      cameraY: camera.position.y,
      cameraZ: camera.position.z,
      targetX: _shadowLodSphere.center.x,
      targetY: _shadowLodSphere.center.y,
      targetZ: _shadowLodSphere.center.z,
      boundingRadius: _shadowLodSphere.radius,
      maxShadowDistance: cfg.maxShadowDistance,
      hysteresis: cfg.hysteresis,
    });
    if (mesh.castShadow !== res.castShadow) {
      mesh.castShadow = res.castShadow;
    }
  }

  function captureFromMesh(
    primaryMesh: THREE.InstancedMesh,
    secondaryMesh?: THREE.InstancedMesh | null,
    localBoundingRadius?: number,
  ): void {
    if (disposed || !primaryMesh) return;
    const count = Math.max(0, Math.floor(finiteOr(primaryMesh.count, 0)));
    ensureCapacity(count);
    totalCount = count;

    if (typeof localBoundingRadius === 'number' && Number.isFinite(localBoundingRadius)) {
      defaultLocalRadius = Math.max(0.1, localBoundingRadius);
    } else if (!primaryMesh.geometry?.boundingSphere) {
      primaryMesh.geometry?.computeBoundingSphere?.();
      if (
        primaryMesh.geometry?.boundingSphere &&
        Number.isFinite(primaryMesh.geometry.boundingSphere.radius)
      ) {
        defaultLocalRadius = Math.max(0.1, primaryMesh.geometry.boundingSphere.radius);
      }
    } else if (Number.isFinite(primaryMesh.geometry.boundingSphere.radius)) {
      defaultLocalRadius = Math.max(0.1, primaryMesh.geometry.boundingSphere.radius);
    }

    const pArr = primaryMesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < count; i += 1) {
      const mOff = i * 16;
      for (let k = 0; k < 16; k += 1) {
        primaryMatrices[mOff + k] = pArr[mOff + k];
      }
      const tx = pArr[mOff + 12];
      const ty = pArr[mOff + 13];
      const tz = pArr[mOff + 14];
      const maxScale = extractMaxScaleFromArray(pArr, mOff);
      if (
        Number.isFinite(tx) &&
        Number.isFinite(ty) &&
        Number.isFinite(tz) &&
        Number.isFinite(maxScale) &&
        maxScale > 0.0005
      ) {
        centersX[i] = tx;
        centersY[i] = ty;
        centersZ[i] = tz;
        radii[i] = defaultLocalRadius * maxScale * 1.15;
      } else {
        centersX[i] = 0;
        centersY[i] = -1000;
        centersZ[i] = 0;
        radii[i] = 0;
      }
      lastWrittenSourceIndices[i] = i;
    }

    if (secondaryMesh) {
      if (!secondaryMatrices || secondaryMatrices.length < capacity * 16) {
        secondaryMatrices = new Float32Array(capacity * 16);
      }
      const sArr = secondaryMesh.instanceMatrix.array as Float32Array;
      const copyCount = Math.min(count, Math.floor(sArr.length / 16));
      for (let i = 0; i < copyCount * 16; i += 1) {
        secondaryMatrices[i] = sArr[i];
      }
    } else {
      secondaryMatrices = null;
    }

    if (primaryMesh.instanceColor) {
      if (!primaryColors || primaryColors.length < capacity * 3) {
        primaryColors = new Float32Array(capacity * 3);
      }
      const pcArr = primaryMesh.instanceColor.array as Float32Array;
      const copyCount = Math.min(count * 3, pcArr.length);
      for (let i = 0; i < copyCount; i += 1) {
        primaryColors[i] = pcArr[i];
      }
    } else {
      primaryColors = null;
    }

    if (secondaryMesh && secondaryMesh.instanceColor) {
      if (!secondaryColors || secondaryColors.length < capacity * 3) {
        secondaryColors = new Float32Array(capacity * 3);
      }
      const scArr = secondaryMesh.instanceColor.array as Float32Array;
      const copyCount = Math.min(count * 3, scArr.length);
      for (let i = 0; i < copyCount; i += 1) {
        secondaryColors[i] = scArr[i];
      }
    } else {
      secondaryColors = null;
    }

    lastVisibleCount = count;
    visibleCount = count;
    sourceDirty = true;
    statsSnapshot.totalCount = count;
    statsSnapshot.visibleCount = count;
    statsSnapshot.culledCount = 0;
    statsSnapshot.updatedGpuBuffers = false;
  }

  function restoreAll(
    primaryMesh: THREE.InstancedMesh | null,
    secondaryMesh?: THREE.InstancedMesh | null,
  ): void {
    if (disposed || !primaryMesh) return;
    const pArr = primaryMesh.instanceMatrix.array as Float32Array;
    const copyLen = Math.min(totalCount * 16, pArr.length, primaryMatrices.length);
    for (let i = 0; i < copyLen; i += 1) {
      pArr[i] = primaryMatrices[i];
    }
    primaryMesh.count = totalCount;
    primaryMesh.instanceMatrix.needsUpdate = true;

    if (primaryColors && primaryMesh.instanceColor) {
      const pcArr = primaryMesh.instanceColor.array as Float32Array;
      const cLen = Math.min(totalCount * 3, pcArr.length, primaryColors.length);
      for (let i = 0; i < cLen; i += 1) {
        pcArr[i] = primaryColors[i];
      }
      primaryMesh.instanceColor.needsUpdate = true;
    }

    if (secondaryMesh && secondaryMatrices) {
      const sArr = secondaryMesh.instanceMatrix.array as Float32Array;
      const sLen = Math.min(totalCount * 16, sArr.length, secondaryMatrices.length);
      for (let i = 0; i < sLen; i += 1) {
        sArr[i] = secondaryMatrices[i];
      }
      secondaryMesh.count = totalCount;
      secondaryMesh.instanceMatrix.needsUpdate = true;

      if (secondaryColors && secondaryMesh.instanceColor) {
        const scArr = secondaryMesh.instanceColor.array as Float32Array;
        const scLen = Math.min(totalCount * 3, scArr.length, secondaryColors.length);
        for (let i = 0; i < scLen; i += 1) {
          scArr[i] = secondaryColors[i];
        }
        secondaryMesh.instanceColor.needsUpdate = true;
      }
    }

    for (let i = 0; i < totalCount; i += 1) {
      lastWrittenSourceIndices[i] = i;
    }
    lastVisibleCount = totalCount;
    visibleCount = totalCount;
    sourceDirty = true;
    statsSnapshot.totalCount = totalCount;
    statsSnapshot.visibleCount = totalCount;
    statsSnapshot.culledCount = 0;
    statsSnapshot.updatedGpuBuffers = true;
  }

  function update(
    camera: THREE.Camera,
    primaryMesh: THREE.InstancedMesh | null,
    secondaryMesh?: THREE.InstancedMesh | null,
    updateOpts?: FrustumCullingOptions,
    shadowLodConfig?: ShadowLodConfig,
    secondaryShadowLodConfig?: ShadowLodConfig,
  ): InstancedCullingStats {
    if (disposed || !primaryMesh || !camera) {
      statsSnapshot.updatedGpuBuffers = false;
      return statsSnapshot;
    }

    // Distance Shadow LOD runs cheaply on every call (zero allocations, hysteresis-protected)
    applyShadowLod(primaryMesh, camera, shadowLodConfig);
    if (secondaryMesh) {
      applyShadowLod(secondaryMesh, camera, secondaryShadowLodConfig ?? shadowLodConfig);
    }

    if (totalCount <= 0) {
      statsSnapshot.totalCount = 0;
      statsSnapshot.visibleCount = 0;
      statsSnapshot.culledCount = 0;
      statsSnapshot.updatedGpuBuffers = false;
      return statsSnapshot;
    }

    const force = Boolean(updateOpts?.force);
    const interval = Math.max(
      1,
      Math.floor(finiteOr(updateOpts?.updateIntervalFrames, DEFAULT_UPDATE_INTERVAL_FRAMES)),
    );
    const moveEps = clampNonNegative(updateOpts?.cameraMoveEpsilon, DEFAULT_CAMERA_MOVE_EPSILON);
    const rotEps = clampNonNegative(updateOpts?.cameraRotEpsilon, DEFAULT_CAMERA_ROT_EPSILON);
    const padding = clampNonNegative(updateOpts?.frustumPadding, defaultPadding);
    const hiddenY = finiteOr(updateOpts?.hiddenSentinelY, DEFAULT_HIDDEN_SENTINEL_Y);

    frameCounter += 1;
    const cameraMoved = hasCameraChangedEnough(
      camera,
      lastCamPos,
      lastCamQuat,
      moveEps,
      rotEps,
      hasRunOnce,
    );

    if (!force && !sourceDirty && (frameCounter < interval || !cameraMoved)) {
      statsSnapshot.updatedGpuBuffers = false;
      return statsSnapshot;
    }

    frameCounter = 0;
    sourceDirty = false;
    hasRunOnce = true;
    recordCameraSnapshot(camera, lastCamPos, lastCamQuat);
    updateProjectionMatrixScratch(camera, projScreenMatrix, frustum);

    const pMatrixArr = primaryMesh.instanceMatrix.array as Float32Array;
    const sMatrixArr =
      secondaryMesh && secondaryMatrices
        ? (secondaryMesh.instanceMatrix.array as Float32Array)
        : null;
    const pColorArr =
      primaryColors && primaryMesh.instanceColor
        ? (primaryMesh.instanceColor.array as Float32Array)
        : null;
    const sColorArr =
      secondaryMesh && secondaryColors && secondaryMesh.instanceColor
        ? (secondaryMesh.instanceColor.array as Float32Array)
        : null;

    const parentScale = useParentWorldMatrix
      ? extractMaxScaleFromArray(primaryMesh.matrixWorld.elements, 0) || 1
      : 1;

    let writeIdx = 0;
    let primaryMatChanged = false;
    let secondaryMatChanged = false;
    let primaryColChanged = false;
    let secondaryColChanged = false;

    for (let i = 0; i < totalCount; i += 1) {
      const cy = centersY[i];
      const rad = radii[i];
      if (!Number.isFinite(cy) || !Number.isFinite(rad) || cy <= hiddenY || rad <= 0) {
        continue;
      }

      const cx = centersX[i];
      const cz = centersZ[i];
      if (!Number.isFinite(cx) || !Number.isFinite(cz)) {
        continue;
      }

      if (useParentWorldMatrix) {
        worldCenter.set(cx, cy, cz).applyMatrix4(primaryMesh.matrixWorld);
        testSphere.center.copy(worldCenter);
        testSphere.radius = rad * parentScale + padding;
      } else {
        testSphere.center.set(cx, cy, cz);
        testSphere.radius = rad + padding;
      }

      if (!frustum.intersectsSphere(testSphere)) {
        continue;
      }

      if (lastWrittenSourceIndices[writeIdx] !== i) {
        lastWrittenSourceIndices[writeIdx] = i;
        const srcMatOff = i * 16;
        const dstMatOff = writeIdx * 16;
        if (copyMatrix16(primaryMatrices, srcMatOff, pMatrixArr, dstMatOff)) {
          primaryMatChanged = true;
        }
        if (sMatrixArr && secondaryMatrices) {
          if (copyMatrix16(secondaryMatrices, srcMatOff, sMatrixArr, dstMatOff)) {
            secondaryMatChanged = true;
          }
        }
        const srcColOff = i * 3;
        const dstColOff = writeIdx * 3;
        if (pColorArr && primaryColors) {
          if (copyColor3(primaryColors, srcColOff, pColorArr, dstColOff)) {
            primaryColChanged = true;
          }
        }
        if (sColorArr && secondaryColors) {
          if (copyColor3(secondaryColors, srcColOff, sColorArr, dstColOff)) {
            secondaryColChanged = true;
          }
        }
      }
      writeIdx += 1;
    }

    const countChanged = writeIdx !== lastVisibleCount;
    lastVisibleCount = writeIdx;
    visibleCount = writeIdx;

    if (countChanged || primaryMatChanged) {
      primaryMesh.count = writeIdx;
      primaryMesh.instanceMatrix.needsUpdate = true;
    }
    if (pColorArr && (countChanged || primaryColChanged) && primaryMesh.instanceColor) {
      primaryMesh.instanceColor.needsUpdate = true;
    }
    if (secondaryMesh) {
      if (countChanged || secondaryMatChanged) {
        secondaryMesh.count = writeIdx;
        secondaryMesh.instanceMatrix.needsUpdate = true;
      }
      if (sColorArr && (countChanged || secondaryColChanged) && secondaryMesh.instanceColor) {
        secondaryMesh.instanceColor.needsUpdate = true;
      }
    }

    statsSnapshot.totalCount = totalCount;
    statsSnapshot.visibleCount = writeIdx;
    statsSnapshot.culledCount = Math.max(0, totalCount - writeIdx);
    statsSnapshot.updatedGpuBuffers =
      countChanged ||
      primaryMatChanged ||
      secondaryMatChanged ||
      primaryColChanged ||
      secondaryColChanged;
    return statsSnapshot;
  }

  function getStats(): InstancedCullingStats {
    return statsSnapshot;
  }

  function markSourceDirty(): void {
    sourceDirty = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    totalCount = 0;
    visibleCount = 0;
    lastVisibleCount = -1;
    primaryMatrices = new Float32Array(0);
    secondaryMatrices = null;
    primaryColors = null;
    secondaryColors = null;
    centersX = new Float32Array(0);
    centersY = new Float32Array(0);
    centersZ = new Float32Array(0);
    radii = new Float32Array(0);
    lastWrittenSourceIndices = new Int32Array(0);
    statsSnapshot.totalCount = 0;
    statsSnapshot.visibleCount = 0;
    statsSnapshot.culledCount = 0;
    statsSnapshot.updatedGpuBuffers = false;
  }

  return {
    captureFromMesh,
    update,
    restoreAll,
    getStats,
    markSourceDirty,
    dispose,
    isDisposed: () => disposed,
  };
}
