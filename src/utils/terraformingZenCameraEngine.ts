import type { DayNightStageId } from './livingDayNightPaletteEngine';

export const TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION = 2 as const;

export type ZenCameraOrbitStatus =
  | 'idle'
  | 'orbiting'
  | 'user_paused'
  | 'reduced_motion_static'
  | 'exiting';

export interface TerraformingZenCameraConfig {
  readonly desktopBaseFov: number;
  readonly desktopZenFov: number;
  readonly compactBaseFov: number;
  readonly compactZenFov: number;
  readonly desktopTarget: readonly [number, number, number];
  readonly compactTarget: readonly [number, number, number];
  readonly minDistance: number;
  readonly maxDistance: number;
  readonly minPolarRad: number;
  readonly maxPolarRad: number;
  readonly scenicPolarCenterRad: number;
  readonly scenicPolarAmplitudeRad: number;
  readonly scenicPolarFrequencyRadPerSec: number;
  readonly scenicRadiusCenter: number;
  readonly scenicRadiusAmplitude: number;
  readonly scenicRadiusFrequencyRadPerSec: number;
  readonly orbitAngularSpeedRadPerSec: number;
  readonly poseDampingLambda: number;
  readonly fovDampingLambda: number;
}

export const DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG: TerraformingZenCameraConfig = {
  desktopBaseFov: 40,
  desktopZenFov: 36.5,
  compactBaseFov: 50,
  compactZenFov: 45.5,
  desktopTarget: [2.2, 2.2, 0.8],
  compactTarget: [3.2, 2.2, 1.0],
  minDistance: 11,
  maxDistance: 38,
  minPolarRad: 0.36,
  maxPolarRad: Math.PI * 0.47,
  scenicPolarCenterRad: 1.04,
  scenicPolarAmplitudeRad: 0.085,
  scenicPolarFrequencyRadPerSec: 0.14,
  scenicRadiusCenter: 22.4,
  scenicRadiusAmplitude: 1.85,
  scenicRadiusFrequencyRadPerSec: 0.1,
  orbitAngularSpeedRadPerSec: 0.135,
  poseDampingLambda: 2.2,
  fovDampingLambda: 3.4,
};

export interface TerraformingZenCameraState {
  readonly schemaVersion: typeof TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION;
  isZenActive: boolean;
  isUserPaused: boolean;
  isPointerInteracting: boolean;
  isCompactViewport: boolean;
  orbitStatus: ZenCameraOrbitStatus;
  elapsedSec: number;
  azimuthRad: number;
  polarRad: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  baseTargetX: number;
  baseTargetY: number;
  baseTargetZ: number;
  currentFov: number;
  targetFov: number;
  baseFov: number;
  zenFov: number;
  minDistance: number;
  maxDistance: number;
  minPolarRad: number;
  maxPolarRad: number;
  scenicPolarCenterRad: number;
  scenicPolarAmplitudeRad: number;
  scenicPolarFrequencyRadPerSec: number;
  scenicRadiusCenter: number;
  scenicRadiusAmplitude: number;
  scenicRadiusFrequencyRadPerSec: number;
  orbitAngularSpeedRadPerSec: number;
  orbitSpeedScale: number;
  preferAutoOrbitInZen: boolean;
  poseDampingLambda: number;
  fovDampingLambda: number;
  disposed: boolean;
}

export interface TerraformingZenCameraStepOutput {
  shouldApplyCameraPose: boolean;
  shouldApplyFov: boolean;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fov: number;
  orbitStatus: ZenCameraOrbitStatus;
  hudVisible: boolean;
}

export interface TerraformingZenCameraSerializedSnapshot {
  readonly schemaVersion: typeof TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION;
  readonly orbitSpeedScale: number;
  readonly preferAutoOrbitInZen: boolean;
}

export interface CreateTerraformingZenCameraOptions {
  readonly isCompactViewport?: boolean;
  readonly orbitSpeedScale?: number;
  readonly preferAutoOrbitInZen?: boolean;
  readonly config?: Partial<TerraformingZenCameraConfig>;
}

export interface EnterZenModeOptions {
  readonly prefersReducedMotion?: boolean;
  readonly cameraX?: number;
  readonly cameraY?: number;
  readonly cameraZ?: number;
  readonly targetX?: number;
  readonly targetY?: number;
  readonly targetZ?: number;
  readonly currentFov?: number;
}

const MIN_ORBIT_SPEED_SCALE = 0.25;
const MAX_ORBIT_SPEED_SCALE = 2.0;
const MAX_FRAME_DELTA_SEC = 0.1;
const FOV_SETTLE_EPSILON = 0.025;
const MIN_SAFE_FOV = 28;
const MAX_SAFE_FOV = 65;

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeAngleRad(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  const twoPi = Math.PI * 2;
  let wrapped = rad % twoPi;
  if (wrapped > Math.PI) wrapped -= twoPi;
  if (wrapped < -Math.PI) wrapped += twoPi;
  return wrapped;
}

function computeDampFactor(lambda: number, deltaSec: number): number {
  if (deltaSec <= 0 || lambda <= 0) return 0;
  const factor = 1 - Math.exp(-lambda * deltaSec);
  if (!Number.isFinite(factor)) return 1;
  return factor < 0 ? 0 : factor > 1 ? 1 : factor;
}

export function createTerraformingZenCameraState(
  options?: CreateTerraformingZenCameraOptions,
): TerraformingZenCameraState {
  const cfg: TerraformingZenCameraConfig = {
    ...DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG,
    ...(options?.config ?? {}),
  };

  const isCompact = Boolean(options?.isCompactViewport);
  const baseFov = clampFinite(
    isCompact ? cfg.compactBaseFov : cfg.desktopBaseFov,
    MIN_SAFE_FOV,
    MAX_SAFE_FOV,
    isCompact ? 50 : 40,
  );
  const zenFov = clampFinite(
    isCompact ? cfg.compactZenFov : cfg.desktopZenFov,
    MIN_SAFE_FOV,
    MAX_SAFE_FOV,
    isCompact ? 45.5 : 36.5,
  );

  const targetTuple = isCompact ? cfg.compactTarget : cfg.desktopTarget;
  const baseTargetX = sanitizeFinite(targetTuple[0], isCompact ? 3.2 : 2.2);
  const baseTargetY = sanitizeFinite(targetTuple[1], 2.2);
  const baseTargetZ = sanitizeFinite(targetTuple[2], isCompact ? 1.0 : 0.8);

  const minDistance = clampFinite(cfg.minDistance, 4, 30, 11);
  const maxDistance = clampFinite(cfg.maxDistance, minDistance + 2, 80, 38);
  const minPolarRad = clampFinite(cfg.minPolarRad, 0.15, Math.PI * 0.45, 0.36);
  const maxPolarRad = clampFinite(cfg.maxPolarRad, minPolarRad + 0.05, Math.PI * 0.49, Math.PI * 0.47);

  const state: TerraformingZenCameraState = {
    schemaVersion: TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION,
    isZenActive: false,
    isUserPaused: false,
    isPointerInteracting: false,
    isCompactViewport: isCompact,
    orbitStatus: 'idle',
    elapsedSec: 0,
    azimuthRad: 0.96,
    polarRad: clampFinite(cfg.scenicPolarCenterRad, minPolarRad, maxPolarRad, 1.04),
    radius: clampFinite(cfg.scenicRadiusCenter, minDistance, maxDistance, 22.4),
    targetX: baseTargetX,
    targetY: baseTargetY,
    targetZ: baseTargetZ,
    baseTargetX,
    baseTargetY,
    baseTargetZ,
    currentFov: baseFov,
    targetFov: baseFov,
    baseFov,
    zenFov,
    minDistance,
    maxDistance,
    minPolarRad,
    maxPolarRad,
    scenicPolarCenterRad: clampFinite(cfg.scenicPolarCenterRad, minPolarRad, maxPolarRad, 1.04),
    scenicPolarAmplitudeRad: clampFinite(cfg.scenicPolarAmplitudeRad, 0, 0.25, 0.085),
    scenicPolarFrequencyRadPerSec: clampFinite(cfg.scenicPolarFrequencyRadPerSec, 0, 2, 0.14),
    scenicRadiusCenter: clampFinite(cfg.scenicRadiusCenter, minDistance, maxDistance, 22.4),
    scenicRadiusAmplitude: clampFinite(cfg.scenicRadiusAmplitude, 0, 6, 1.85),
    scenicRadiusFrequencyRadPerSec: clampFinite(cfg.scenicRadiusFrequencyRadPerSec, 0, 2, 0.1),
    orbitAngularSpeedRadPerSec: clampFinite(cfg.orbitAngularSpeedRadPerSec, 0, 1.2, 0.135),
    orbitSpeedScale: clampFinite(
      options?.orbitSpeedScale,
      MIN_ORBIT_SPEED_SCALE,
      MAX_ORBIT_SPEED_SCALE,
      1,
    ),
    preferAutoOrbitInZen: options?.preferAutoOrbitInZen !== false,
    poseDampingLambda: clampFinite(cfg.poseDampingLambda, 0.1, 20, 2.2),
    fovDampingLambda: clampFinite(cfg.fovDampingLambda, 0.1, 20, 3.4),
    disposed: false,
  };

  return state;
}

export function createTerraformingZenCameraStepOutput(): TerraformingZenCameraStepOutput {
  return {
    shouldApplyCameraPose: false,
    shouldApplyFov: false,
    cameraX: 19,
    cameraY: 15.5,
    cameraZ: 13,
    targetX: 2.2,
    targetY: 2.2,
    targetZ: 0.8,
    fov: 40,
    orbitStatus: 'idle',
    hudVisible: true,
  };
}

/**
 * Captures the camera's live Cartesian position & target into spherical coordinates
 * in-place with zero object allocations so Zen entry/resume never snaps abruptly.
 */
export function syncZenCameraFromCurrentPoseInPlace(
  state: TerraformingZenCameraState,
  cameraX: number,
  cameraY: number,
  cameraZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
): void {
  if (state.disposed) return;

  const tx = sanitizeFinite(targetX, state.baseTargetX);
  const ty = sanitizeFinite(targetY, state.baseTargetY);
  const tz = sanitizeFinite(targetZ, state.baseTargetZ);
  state.targetX = tx;
  state.targetY = ty;
  state.targetZ = tz;

  const dx = sanitizeFinite(cameraX, tx + 16) - tx;
  const dy = sanitizeFinite(cameraY, ty + 13) - ty;
  const dz = sanitizeFinite(cameraZ, tz + 12) - tz;
  const distSq = dx * dx + dy * dy + dz * dz;

  if (!Number.isFinite(distSq) || distSq <= 1e-6) {
    state.radius = clampFinite(state.scenicRadiusCenter, state.minDistance, state.maxDistance, 22.4);
    state.polarRad = clampFinite(state.scenicPolarCenterRad, state.minPolarRad, state.maxPolarRad, 1.04);
    return;
  }

  const rawRadius = Math.sqrt(distSq);
  state.radius = clampFinite(rawRadius, state.minDistance, state.maxDistance, state.scenicRadiusCenter);
  const cosPolar = clampFinite(dy / rawRadius, -1, 1, Math.cos(state.scenicPolarCenterRad));
  state.polarRad = clampFinite(Math.acos(cosPolar), state.minPolarRad, state.maxPolarRad, state.scenicPolarCenterRad);
  state.azimuthRad = normalizeAngleRad(Math.atan2(dx, dz));
}

export function updateZenCameraViewportProfile(
  state: TerraformingZenCameraState,
  isCompactViewport: boolean,
  config: TerraformingZenCameraConfig = DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG,
): void {
  if (state.disposed) return;

  const compact = Boolean(isCompactViewport);
  state.isCompactViewport = compact;
  state.baseFov = clampFinite(
    compact ? config.compactBaseFov : config.desktopBaseFov,
    MIN_SAFE_FOV,
    MAX_SAFE_FOV,
    compact ? 50 : 40,
  );
  state.zenFov = clampFinite(
    compact ? config.compactZenFov : config.desktopZenFov,
    MIN_SAFE_FOV,
    MAX_SAFE_FOV,
    compact ? 45.5 : 36.5,
  );

  const targetTuple = compact ? config.compactTarget : config.desktopTarget;
  state.baseTargetX = sanitizeFinite(targetTuple[0], compact ? 3.2 : 2.2);
  state.baseTargetY = sanitizeFinite(targetTuple[1], 2.2);
  state.baseTargetZ = sanitizeFinite(targetTuple[2], compact ? 1.0 : 0.8);

  state.targetFov = state.isZenActive ? state.zenFov : state.baseFov;
  if (!state.isZenActive && state.orbitStatus === 'idle') {
    state.currentFov = state.baseFov;
    state.targetX = state.baseTargetX;
    state.targetY = state.baseTargetY;
    state.targetZ = state.baseTargetZ;
  }
}

export function enterTerraformingZenMode(
  state: TerraformingZenCameraState,
  options?: EnterZenModeOptions,
): ZenCameraOrbitStatus {
  if (state.disposed) return 'idle';

  const prefersReducedMotion = Boolean(options?.prefersReducedMotion);

  if (
    typeof options?.cameraX === 'number' &&
    typeof options?.cameraY === 'number' &&
    typeof options?.cameraZ === 'number'
  ) {
    syncZenCameraFromCurrentPoseInPlace(
      state,
      options.cameraX,
      options.cameraY,
      options.cameraZ,
      options.targetX ?? state.baseTargetX,
      options.targetY ?? state.baseTargetY,
      options.targetZ ?? state.baseTargetZ,
    );
  }

  if (typeof options?.currentFov === 'number' && Number.isFinite(options.currentFov)) {
    state.currentFov = clampFinite(options.currentFov, MIN_SAFE_FOV, MAX_SAFE_FOV, state.baseFov);
  }

  state.isZenActive = true;
  state.isPointerInteracting = false;
  state.isUserPaused = !state.preferAutoOrbitInZen;
  state.elapsedSec = 0;

  if (prefersReducedMotion) {
    state.targetFov = state.baseFov;
    state.orbitStatus = 'reduced_motion_static';
  } else {
    state.targetFov = state.zenFov;
    state.orbitStatus = state.isUserPaused ? 'user_paused' : 'orbiting';
  }

  return state.orbitStatus;
}

export function exitTerraformingZenMode(
  state: TerraformingZenCameraState,
  prefersReducedMotion: boolean = false,
): ZenCameraOrbitStatus {
  if (state.disposed) return 'idle';

  state.isZenActive = false;
  state.isPointerInteracting = false;
  state.isUserPaused = false;
  state.targetFov = state.baseFov;

  if (prefersReducedMotion || Math.abs(state.currentFov - state.baseFov) <= FOV_SETTLE_EPSILON) {
    state.currentFov = state.baseFov;
    state.orbitStatus = 'idle';
  } else {
    state.orbitStatus = 'exiting';
  }

  return state.orbitStatus;
}

export function notifyZenCameraUserInteractionStart(state: TerraformingZenCameraState): boolean {
  if (state.disposed || !state.isZenActive) return false;

  const wasOrbiting = !state.isUserPaused && state.orbitStatus === 'orbiting';
  state.isPointerInteracting = true;
  state.isUserPaused = true;
  if (state.orbitStatus !== 'reduced_motion_static') {
    state.orbitStatus = 'user_paused';
  }
  return wasOrbiting;
}

export function notifyZenCameraUserInteractionEnd(
  state: TerraformingZenCameraState,
  cameraX: number,
  cameraY: number,
  cameraZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
): void {
  if (state.disposed) return;

  state.isPointerInteracting = false;
  syncZenCameraFromCurrentPoseInPlace(state, cameraX, cameraY, cameraZ, targetX, targetY, targetZ);
}

export function toggleZenCameraOrbitPause(
  state: TerraformingZenCameraState,
  prefersReducedMotion: boolean = false,
): ZenCameraOrbitStatus {
  if (state.disposed || !state.isZenActive) {
    return state.orbitStatus;
  }

  if (prefersReducedMotion) {
    state.isUserPaused = true;
    state.orbitStatus = 'reduced_motion_static';
    return state.orbitStatus;
  }

  state.isUserPaused = !state.isUserPaused;
  state.orbitStatus = state.isUserPaused ? 'user_paused' : 'orbiting';
  return state.orbitStatus;
}

/**
 * Pure, deterministic, 100% Zero-Allocation per-frame step for the Zen cinematic camera.
 * Writes directly into the caller's pre-allocated `out` struct.
 */
export function stepTerraformingZenCameraInPlace(
  state: TerraformingZenCameraState,
  deltaSec: number,
  prefersReducedMotion: boolean,
  out: TerraformingZenCameraStepOutput,
): TerraformingZenCameraStepOutput {
  if (state.disposed) {
    out.shouldApplyCameraPose = false;
    out.shouldApplyFov = false;
    out.orbitStatus = 'idle';
    out.hudVisible = true;
    return out;
  }

  const dt = clampFinite(deltaSec, 0, MAX_FRAME_DELTA_SEC, 0);
  const reducedMotion = Boolean(prefersReducedMotion);

  out.shouldApplyCameraPose = false;
  out.shouldApplyFov = false;
  out.hudVisible = !state.isZenActive;

  if (state.isZenActive) {
    if (reducedMotion) {
      state.orbitStatus = 'reduced_motion_static';
      state.targetFov = state.baseFov;
      if (Math.abs(state.currentFov - state.baseFov) > FOV_SETTLE_EPSILON) {
        state.currentFov = state.baseFov;
        out.shouldApplyFov = true;
      }
      out.fov = state.currentFov;
      out.orbitStatus = state.orbitStatus;
      return out;
    }

    // Smooth cinematic FOV glide while in Zen mode (even when user pauses orbit manually)
    state.targetFov = state.zenFov;
    const fovDiff = state.targetFov - state.currentFov;
    if (Math.abs(fovDiff) > FOV_SETTLE_EPSILON) {
      const fovAlpha = computeDampFactor(state.fovDampingLambda, dt);
      state.currentFov = clampFinite(
        state.currentFov + fovDiff * fovAlpha,
        MIN_SAFE_FOV,
        MAX_SAFE_FOV,
        state.zenFov,
      );
      out.shouldApplyFov = true;
    } else if (state.currentFov !== state.targetFov) {
      state.currentFov = state.targetFov;
      out.shouldApplyFov = true;
    }
    out.fov = state.currentFov;

    if (state.isUserPaused || state.isPointerInteracting) {
      state.orbitStatus = 'user_paused';
      out.orbitStatus = state.orbitStatus;
      return out;
    }

    state.orbitStatus = 'orbiting';
    state.elapsedSec += dt;

    // Advance orbital azimuth smoothly
    const angularDelta = state.orbitAngularSpeedRadPerSec * state.orbitSpeedScale * dt;
    state.azimuthRad = normalizeAngleRad(state.azimuthRad + angularDelta);

    // Gentle vertical and radial breathing around scenic golden-hour framing
    const desiredPolar = clampFinite(
      state.scenicPolarCenterRad +
        Math.sin(state.elapsedSec * state.scenicPolarFrequencyRadPerSec) *
          state.scenicPolarAmplitudeRad,
      state.minPolarRad,
      state.maxPolarRad,
      state.scenicPolarCenterRad,
    );
    const desiredRadius = clampFinite(
      state.scenicRadiusCenter +
        Math.sin(state.elapsedSec * state.scenicRadiusFrequencyRadPerSec + 0.6) *
          state.scenicRadiusAmplitude,
      state.minDistance,
      state.maxDistance,
      state.scenicRadiusCenter,
    );

    const poseAlpha = computeDampFactor(state.poseDampingLambda, dt);
    state.polarRad = clampFinite(
      state.polarRad + (desiredPolar - state.polarRad) * poseAlpha,
      state.minPolarRad,
      state.maxPolarRad,
      desiredPolar,
    );
    state.radius = clampFinite(
      state.radius + (desiredRadius - state.radius) * poseAlpha,
      state.minDistance,
      state.maxDistance,
      desiredRadius,
    );

    // Gently pull look-at target back toward the valley centerpiece
    state.targetX += (state.baseTargetX - state.targetX) * poseAlpha;
    state.targetY += (state.baseTargetY - state.targetY) * poseAlpha;
    state.targetZ += (state.baseTargetZ - state.targetZ) * poseAlpha;

    const sinPolar = Math.sin(state.polarRad);
    const cosPolar = Math.cos(state.polarRad);
    const sinAzimuth = Math.sin(state.azimuthRad);
    const cosAzimuth = Math.cos(state.azimuthRad);

    out.cameraX = state.targetX + state.radius * sinPolar * sinAzimuth;
    out.cameraY = state.targetY + state.radius * cosPolar;
    out.cameraZ = state.targetZ + state.radius * sinPolar * cosAzimuth;
    out.targetX = state.targetX;
    out.targetY = state.targetY;
    out.targetZ = state.targetZ;
    out.shouldApplyCameraPose = true;
    out.orbitStatus = state.orbitStatus;
    return out;
  }

  // Exiting Zen mode: smoothly restore FOV to normal baseFov, then settle idle
  if (state.orbitStatus === 'exiting') {
    state.targetFov = state.baseFov;
    const fovDiff = state.targetFov - state.currentFov;
    if (reducedMotion || Math.abs(fovDiff) <= FOV_SETTLE_EPSILON) {
      state.currentFov = state.baseFov;
      state.orbitStatus = 'idle';
      out.shouldApplyFov = true;
    } else {
      const fovAlpha = computeDampFactor(state.fovDampingLambda * 1.4, dt);
      state.currentFov = clampFinite(
        state.currentFov + fovDiff * fovAlpha,
        MIN_SAFE_FOV,
        MAX_SAFE_FOV,
        state.baseFov,
      );
      out.shouldApplyFov = true;
    }
    out.fov = state.currentFov;
    out.orbitStatus = state.orbitStatus;
    return out;
  }

  state.orbitStatus = 'idle';
  out.fov = state.currentFov;
  out.orbitStatus = 'idle';
  return out;
}

export function buildZenScreenshotFilename(
  stageId: DayNightStageId | string,
  timestampMs?: number,
): string {
  const safeStage =
    stageId === 'warm_day' ||
    stageId === 'pink_orange_sunset' ||
    stageId === 'violet_twilight' ||
    stageId === 'deep_night'
      ? stageId
      : 'valley';

  const date =
    typeof timestampMs === 'number' && Number.isFinite(timestampMs)
      ? new Date(timestampMs)
      : new Date();

  const pad2 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
  const stamp = [
    date.getUTCFullYear(),
    pad2(date.getUTCMonth() + 1),
    pad2(date.getUTCDate()),
    '-',
    pad2(date.getUTCHours()),
    pad2(date.getUTCMinutes()),
    pad2(date.getUTCSeconds()),
  ].join('');

  return `takvin-${safeStage}-${stamp}.png`;
}

export function serializeTerraformingZenCameraState(
  state: TerraformingZenCameraState,
): TerraformingZenCameraSerializedSnapshot {
  return {
    schemaVersion: TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION,
    orbitSpeedScale: clampFinite(
      state.orbitSpeedScale,
      MIN_ORBIT_SPEED_SCALE,
      MAX_ORBIT_SPEED_SCALE,
      1,
    ),
    preferAutoOrbitInZen: Boolean(state.preferAutoOrbitInZen),
  };
}

export function deserializeTerraformingZenCameraState(
  snapshot: unknown,
  fallback?: TerraformingZenCameraState,
): TerraformingZenCameraState {
  const base = fallback ? { ...fallback } : createTerraformingZenCameraState();
  if (!snapshot || typeof snapshot !== 'object') {
    return base;
  }

  const candidate = snapshot as Partial<TerraformingZenCameraSerializedSnapshot>;
  if (candidate.schemaVersion !== TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION) {
    return base;
  }

  base.orbitSpeedScale = clampFinite(
    candidate.orbitSpeedScale,
    MIN_ORBIT_SPEED_SCALE,
    MAX_ORBIT_SPEED_SCALE,
    base.orbitSpeedScale,
  );
  if (typeof candidate.preferAutoOrbitInZen === 'boolean') {
    base.preferAutoOrbitInZen = candidate.preferAutoOrbitInZen;
  }

  return base;
}

export function disposeTerraformingZenCameraState(state: TerraformingZenCameraState): void {
  state.isZenActive = false;
  state.isUserPaused = false;
  state.isPointerInteracting = false;
  state.orbitStatus = 'idle';
  state.elapsedSec = 0;
  state.currentFov = state.baseFov;
  state.targetFov = state.baseFov;
  state.disposed = true;
}
