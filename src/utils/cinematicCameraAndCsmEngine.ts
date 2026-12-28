/**
 * Takvin: Architect of Planets — Wave 6
 * Silky Cinematic RTS Camera Controller Helpers & Texel-Snapped Camera-Following Shadow Frustum.
 *
 * CSM Compatibility Report (`three@^0.187.0`):
 * - `three-csm` package is unavailable/unmaintained for `three@^0.187.0`.
 * - Built-in `three/examples/jsm/csm/CSM.js` directly overwrites `material.onBeforeCompile`
 *   and mutates global `THREE.ShaderChunk.lights_fragment_begin`, breaking `livingWindShader.ts`
 *   and custom terrain PBR shaders (war scorch, lushness, drifting cloud shadows).
 * - Therefore, Wave 6 uses a **Zero-Allocation Texel-Snapped Camera-Following Shadow Frustum**
 *   for `graphicsQuality === 'high' && !isLowSafeMode`, keeping shadows razor-sharp near the
 *   camera with zero shadow swimming/shimmering and 100% `onBeforeCompile` compatibility.
 */

import * as THREE from 'three';

export const CSM_COMPATIBILITY_REPORT = {
  package: 'three-csm / three/examples/jsm/csm/CSM.js',
  threeVersion: '^0.187.0',
  compatibleWithOnBeforeCompile: false,
  strategy: 'texel_snapped_camera_following_frustum',
  reason:
    'CSM.js mutates global ShaderChunk.lights_fragment_begin and overwrites material.onBeforeCompile, conflicting with livingWindShader and terrain PBR shaders.',
} as const;

export const RTS_CAMERA_DAMPING_FACTOR = 0.068 as const;
export const MIN_FLIGHT_DURATION_SEC = 0.52 as const;
export const MAX_FLIGHT_DURATION_SEC = 1.32 as const;

export interface CameraDampingConfig {
  readonly enableDamping: boolean;
  readonly dampingFactor: number;
}

export interface CinematicFlightState {
  active: boolean;
  elapsed: number;
  duration: number;
  arcHeight: number;
  startTarget: THREE.Vector3;
  startCamera: THREE.Vector3;
  target: THREE.Vector3;
  camera: THREE.Vector3;
}

export interface StartCinematicFlightOptions {
  readonly prefersReducedMotion?: boolean;
  readonly durationSec?: number;
  readonly maxArcHeight?: number;
  readonly minGroundClearance?: number;
  readonly oceanLevel?: number;
  readonly getGroundY?: (x: number, z: number) => number;
}

export interface ShadowFrustumConfig {
  readonly useTexelSnappedTightFrustum: boolean;
  readonly frustumHalfSize: number;
  readonly shadowMapSize: number;
  readonly texelWorldSize: number;
}

export interface TexelSnapScratch {
  readonly forward: THREE.Vector3;
  readonly right: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly lightOffset: THREE.Vector3;
  readonly worldUp: THREE.Vector3;
  readonly snappedTarget: THREE.Vector3;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeVec3InPlace(v: THREE.Vector3, fallbackX = 0, fallbackY = 0, fallbackZ = 0): void {
  if (!Number.isFinite(v.x)) v.x = fallbackX;
  if (!Number.isFinite(v.y)) v.y = fallbackY;
  if (!Number.isFinite(v.z)) v.z = fallbackZ;
}

/**
 * Smooth cubic deceleration curve (`0 -> 1`).
 */
export function easeOutCubic(t: number): number {
  const x = clampFinite(t, 0, 1, 0);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

/**
 * Resolves smooth RTS camera damping respecting `prefersReducedMotion`.
 */
export function resolveCameraDampingConfig(prefersReducedMotion: boolean): CameraDampingConfig {
  if (prefersReducedMotion) {
    return { enableDamping: false, dampingFactor: 1.0 };
  }
  return { enableDamping: true, dampingFactor: RTS_CAMERA_DAMPING_FACTOR };
}

/**
 * Creates a single pre-allocated flight state struct to store inside a `useRef`.
 */
export function createCinematicFlightState(): CinematicFlightState {
  return {
    active: false,
    elapsed: 0,
    duration: 0.78,
    arcHeight: 0,
    startTarget: new THREE.Vector3(),
    startCamera: new THREE.Vector3(),
    target: new THREE.Vector3(),
    camera: new THREE.Vector3(),
  };
}

/**
 * Ensures camera Y stays strictly above terrain height and ocean floor.
 * Mutates `camPos` in-place (zero allocations).
 */
export function clampCameraAboveGroundInPlace(
  camPos: THREE.Vector3,
  getGroundY: ((x: number, z: number) => number) | null | undefined,
  oceanLevel = -8.5,
  minClearance = 12.0,
): number {
  sanitizeVec3InPlace(camPos, 0, 80, 0);
  const safeOcean = clampFinite(oceanLevel, -200, 200, -8.5);
  const safeClearance = clampFinite(minClearance, 1.5, 120, 12.0);
  let groundY = safeOcean;
  if (typeof getGroundY === 'function') {
    const sampled = getGroundY(camPos.x, camPos.z);
    if (Number.isFinite(sampled)) {
      groundY = sampled;
    }
  }
  const minY = Math.max(safeOcean + safeClearance * 0.6, groundY + safeClearance);
  if (camPos.y < minY) {
    camPos.y = minY;
  }
  return minY;
}

/**
 * Starts a silky `easeOutCubic` camera flight in-place (zero allocations).
 * In `prefersReducedMotion`, immediately snaps target/camera and disables flight.
 */
export function startCinematicFlightInPlace(
  state: CinematicFlightState,
  currentTarget: THREE.Vector3,
  currentCamera: THREE.Vector3,
  goalTargetX: number,
  goalTargetY: number,
  goalTargetZ: number,
  goalCamX: number,
  goalCamY: number,
  goalCamZ: number,
  options?: StartCinematicFlightOptions,
): boolean {
  const gtx = clampFinite(goalTargetX, -4000, 4000, 0);
  const gty = clampFinite(goalTargetY, -200, 1500, 0);
  const gtz = clampFinite(goalTargetZ, -4000, 4000, 0);
  const gcx = clampFinite(goalCamX, -5000, 5000, gtx + 120);
  const gcy = clampFinite(goalCamY, -200, 2500, gty + 140);
  const gcz = clampFinite(goalCamZ, -5000, 5000, gtz + 120);

  state.target.set(gtx, gty, gtz);
  state.camera.set(gcx, gcy, gcz);
  clampCameraAboveGroundInPlace(
    state.camera,
    options?.getGroundY,
    options?.oceanLevel,
    options?.minGroundClearance ?? 12.0,
  );

  if (options?.prefersReducedMotion) {
    currentTarget.copy(state.target);
    currentCamera.copy(state.camera);
    state.active = false;
    state.elapsed = 0;
    state.arcHeight = 0;
    return false;
  }

  sanitizeVec3InPlace(currentTarget, gtx, gty, gtz);
  sanitizeVec3InPlace(currentCamera, gcx, gcy, gcz);
  state.startTarget.copy(currentTarget);
  state.startCamera.copy(currentCamera);

  const dist = state.startTarget.distanceTo(state.target);
  const autoDuration = clampFinite(
    0.52 + (dist / 1200) * 0.72,
    MIN_FLIGHT_DURATION_SEC,
    MAX_FLIGHT_DURATION_SEC,
    0.82,
  );
  state.duration = clampFinite(
    options?.durationSec,
    0.15,
    3.0,
    autoDuration,
  );
  const maxArc = clampFinite(options?.maxArcHeight, 0, 260, 115);
  state.arcHeight = Math.min(maxArc, Math.max(0, (dist - 140) * 0.14));
  state.elapsed = 0;
  state.active = true;
  return true;
}

/**
 * Advances an active cinematic flight by `dtSeconds` using `easeOutCubic` + subtle vertical arc.
 * Strictly zero-allocation; mutates `outTarget` and `outCamera` in-place.
 * Returns `true` when the flight completes on this step.
 */
export function stepCinematicFlightInPlace(
  state: CinematicFlightState,
  dtSeconds: number,
  outTarget: THREE.Vector3,
  outCamera: THREE.Vector3,
  options?: {
    prefersReducedMotion?: boolean;
    getGroundY?: (x: number, z: number) => number;
    oceanLevel?: number;
    minGroundClearance?: number;
  },
): boolean {
  if (!state.active) return false;

  if (options?.prefersReducedMotion) {
    outTarget.copy(state.target);
    outCamera.copy(state.camera);
    clampCameraAboveGroundInPlace(
      outCamera,
      options.getGroundY,
      options.oceanLevel,
      options.minGroundClearance ?? 12.0,
    );
    state.active = false;
    state.elapsed = state.duration;
    return true;
  }

  const safeDt = clampFinite(dtSeconds, 0, 0.1, 0.016);
  const safeDuration = Math.max(0.05, clampFinite(state.duration, 0.05, 5, 0.8));
  state.elapsed += safeDt;
  const rawT = clampFinite(state.elapsed / safeDuration, 0, 1, 1);
  const eased = easeOutCubic(rawT);

  outTarget.lerpVectors(state.startTarget, state.target, eased);
  outCamera.lerpVectors(state.startCamera, state.camera, eased);

  // Subtle parabolic altitude lift on long city-to-city jumps (vanishes smoothly at endpoints)
  if (state.arcHeight > 0.5) {
    outCamera.y += Math.sin(rawT * Math.PI) * state.arcHeight;
  }

  clampCameraAboveGroundInPlace(
    outCamera,
    options?.getGroundY,
    options?.oceanLevel,
    options?.minGroundClearance ?? 12.0,
  );

  if (rawT >= 1) {
    outTarget.copy(state.target);
    outCamera.copy(state.camera);
    state.active = false;
    return true;
  }
  return false;
}

/**
 * Pre-allocates scratch vectors for zero-allocation texel-snapped shadow frustum updates.
 */
export function createTexelSnapScratch(): TexelSnapScratch {
  return {
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    lightOffset: new THREE.Vector3(),
    worldUp: new THREE.Vector3(0, 1, 0),
    snappedTarget: new THREE.Vector3(),
  };
}

/**
 * Computes optimal orthographic shadow frustum half-extent based on graphics tier and zoom.
 * Tightens frustum around the camera ONLY in `high` non-Auto-Lite mode for ultra-crisp shadows.
 */
export function resolveShadowFrustumConfig(options: {
  graphicsQuality?: string | null;
  isLowSafeMode?: boolean;
  shadowMapSize?: number;
  cameraDistance?: number;
}): ShadowFrustumConfig {
  const safeMapSize = Math.max(256, Math.min(4096, Math.floor(clampFinite(options.shadowMapSize, 256, 4096, 1024))));
  const useTight = options.graphicsQuality === 'high' && !options.isLowSafeMode;

  if (!useTight) {
    const frustumHalfSize = 560;
    return {
      useTexelSnappedTightFrustum: false,
      frustumHalfSize,
      shadowMapSize: safeMapSize,
      texelWorldSize: (frustumHalfSize * 2) / safeMapSize,
    };
  }

  const dist = clampFinite(options.cameraDistance, 40, 1600, 220);
  // Crisp near-camera coverage: ~180 at close RTS zoom up to 440 at wide tactical zoom
  const frustumHalfSize = clampFinite(dist * 0.92 + 75, 180, 440, 260);
  return {
    useTexelSnappedTightFrustum: true,
    frustumHalfSize,
    shadowMapSize: safeMapSize,
    texelWorldSize: (frustumHalfSize * 2) / safeMapSize,
  };
}

/**
 * Snaps a directional light's shadow frustum anchor rigidly to world-space shadow texels
 * so shadows stay razor-sharp and never shimmer/crawl as the camera pans.
 * Strictly ZERO heap allocations.
 */
export function updateTexelSnappedShadowFrustumInPlace(
  light: THREE.DirectionalLight | null | undefined,
  targetObj: THREE.Object3D | null | undefined,
  focusX: number,
  focusY: number,
  focusZ: number,
  sunOffsetX: number,
  sunOffsetY: number,
  sunOffsetZ: number,
  shadowMapSize: number,
  frustumHalfSize: number,
  scratch: TexelSnapScratch,
): boolean {
  if (!light || !targetObj) return false;
  const fx = clampFinite(focusX, -4000, 4000, 0);
  const fy = clampFinite(focusY, -500, 1500, 0);
  const fz = clampFinite(focusZ, -4000, 4000, 0);
  const ox = clampFinite(sunOffsetX, -4000, 4000, 280);
  const oy = clampFinite(sunOffsetY, -4000, 4000, 220);
  const oz = clampFinite(sunOffsetZ, -4000, 4000, 190);

  const safeMapSize = Math.max(256, Math.min(4096, Math.floor(clampFinite(shadowMapSize, 256, 4096, 1024))));
  const safeHalf = clampFinite(frustumHalfSize, 64, 1200, 280);

  scratch.lightOffset.set(ox, oy, oz);
  if (scratch.lightOffset.lengthSq() < 1) {
    scratch.lightOffset.set(280, 220, 190);
  }
  scratch.forward.copy(scratch.lightOffset).normalize();

  // Construct stable orthonormal light basis
  if (Math.abs(scratch.forward.dot(scratch.worldUp)) > 0.98) {
    scratch.right.set(1, 0, 0).cross(scratch.forward).normalize();
  } else {
    scratch.right.copy(scratch.worldUp).cross(scratch.forward).normalize();
  }
  scratch.up.copy(scratch.forward).cross(scratch.right).normalize();

  const texelWorldSize = (safeHalf * 2) / safeMapSize;
  scratch.snappedTarget.set(fx, fy, fz);

  const projRight = scratch.snappedTarget.dot(scratch.right);
  const projUp = scratch.snappedTarget.dot(scratch.up);
  const projFwd = scratch.snappedTarget.dot(scratch.forward);

  const snappedRight = Math.floor(projRight / texelWorldSize + 0.5) * texelWorldSize;
  const snappedUp = Math.floor(projUp / texelWorldSize + 0.5) * texelWorldSize;

  targetObj.position
    .set(0, 0, 0)
    .addScaledVector(scratch.right, snappedRight)
    .addScaledVector(scratch.up, snappedUp)
    .addScaledVector(scratch.forward, projFwd);
  targetObj.updateMatrixWorld();

  light.position.copy(targetObj.position).add(scratch.lightOffset);

  const shadowCam = light.shadow?.camera;
  if (shadowCam instanceof THREE.OrthographicCamera) {
    const delta = Math.abs(shadowCam.right - safeHalf);
    if (delta > 0.5) {
      shadowCam.left = -safeHalf;
      shadowCam.right = safeHalf;
      shadowCam.top = safeHalf;
      shadowCam.bottom = -safeHalf;
      shadowCam.updateProjectionMatrix();
    }
  }

  return true;
}
