export type LodDistanceBand = 'near' | 'medium' | 'far';

export type AdaptiveQualityTier = 'high' | 'balanced' | 'mobile_saver';

export interface LodEvaluationInput {
  cameraDistance: number;
  planetRadius: number;
  smoothedDeltaSeconds: number;
  maxPilgrimInstances: number;
  maxSwarmInstances: number;
  isMobileViewport?: boolean;
}

export interface Dao3DLodDirective {
  distanceBand: LodDistanceBand;
  qualityTier: AdaptiveQualityTier;
  showManifestations: boolean;
  showAvatarAndDomain: boolean;
  showEcosystemAndPilgrims: boolean;
  showFusionArcs: boolean;
  activePilgrimCount: number;
  activeSwarmCount: number;
  animationStride: number;
  estimatedDrawCallBudget: number;
}

const DEFAULT_FALLBACK_PLANET_RADIUS = 1;
const DEFAULT_FALLBACK_CAMERA_DISTANCE = 4;
const DEFAULT_FRAME_DELTA_SECONDS = 1 / 60;
const MIN_CLAMPED_DELTA_SECONDS = 0.004;
const MAX_CLAMPED_DELTA_SECONDS = 0.1;

function sanitizePositiveNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function sanitizeInstanceCapacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

/**
 * Classifies the camera distance relative to the planet radius into a discrete LOD band.
 * Guards against NaN, Infinity, and non-positive values with deterministic fallbacks.
 */
export function classifyLodDistanceBand(
  cameraDistance: number,
  planetRadius: number,
): LodDistanceBand {
  const safeRadius = sanitizePositiveNumber(
    planetRadius,
    DEFAULT_FALLBACK_PLANET_RADIUS,
  );
  const safeDistance = sanitizePositiveNumber(
    cameraDistance,
    DEFAULT_FALLBACK_CAMERA_DISTANCE,
  );
  const ratio = safeDistance / safeRadius;

  if (ratio <= 3.6) {
    return 'near';
  }
  if (ratio <= 6.8) {
    return 'medium';
  }
  return 'far';
}

/**
 * Classifies the adaptive quality tier from smoothed frame delta time and viewport class.
 * Guards against NaN, Infinity, and negative/zero deltas by falling back to 1/60s.
 */
export function classifyAdaptiveQualityTier(
  smoothedDeltaSeconds: number,
  isMobileViewport = false,
): AdaptiveQualityTier {
  const safeDelta =
    typeof smoothedDeltaSeconds === 'number' &&
    Number.isFinite(smoothedDeltaSeconds) &&
    smoothedDeltaSeconds > 0
      ? smoothedDeltaSeconds
      : DEFAULT_FRAME_DELTA_SECONDS;
  const mobile = Boolean(isMobileViewport);

  if (safeDelta >= 0.042 || (mobile && safeDelta >= 0.032)) {
    return 'mobile_saver';
  }
  if (safeDelta >= 0.024 || mobile) {
    return 'balanced';
  }
  return 'high';
}

/**
 * Updates the exponentially smoothed frame delta (in seconds) while clamping raw frame
 * delta into 0.004..0.1s so background tab-switch spikes never falsely trigger saver mode.
 */
export function updateSmoothedFrameDelta(
  previousSmoothed: number,
  rawDeltaSeconds: number,
  alpha = 0.15,
): number {
  const safePrevious =
    typeof previousSmoothed === 'number' &&
    Number.isFinite(previousSmoothed) &&
    previousSmoothed > 0
      ? Math.max(
          MIN_CLAMPED_DELTA_SECONDS,
          Math.min(MAX_CLAMPED_DELTA_SECONDS, previousSmoothed),
        )
      : DEFAULT_FRAME_DELTA_SECONDS;

  const clampedRaw =
    typeof rawDeltaSeconds === 'number' &&
    Number.isFinite(rawDeltaSeconds) &&
    rawDeltaSeconds > 0
      ? Math.max(
          MIN_CLAMPED_DELTA_SECONDS,
          Math.min(MAX_CLAMPED_DELTA_SECONDS, rawDeltaSeconds),
        )
      : DEFAULT_FRAME_DELTA_SECONDS;

  const safeAlpha =
    typeof alpha === 'number' && Number.isFinite(alpha) && alpha > 0
      ? Math.max(0.01, Math.min(1, alpha))
      : 0.15;

  return safePrevious + (clampedRaw - safePrevious) * safeAlpha;
}

/**
 * Evaluates the full 3D LOD & InstancedMesh budget directive for Planet3D.
 * Pure, deterministic, and optionally mutates a pre-allocated output object for zero-allocation loops.
 */
export function computeDao3DLodDirective(
  input: LodEvaluationInput,
  out?: Dao3DLodDirective,
): Dao3DLodDirective {
  const safeInput = input ?? ({} as LodEvaluationInput);
  const distanceBand = classifyLodDistanceBand(
    safeInput.cameraDistance,
    safeInput.planetRadius,
  );
  const qualityTier = classifyAdaptiveQualityTier(
    safeInput.smoothedDeltaSeconds,
    Boolean(safeInput.isMobileViewport),
  );

  const maxPilgrims = sanitizeInstanceCapacity(safeInput.maxPilgrimInstances);
  const maxSwarms = sanitizeInstanceCapacity(safeInput.maxSwarmInstances);

  const showManifestations = true;
  const isExtremeFarSaver =
    distanceBand === 'far' && qualityTier === 'mobile_saver';
  const showAvatarAndDomain = !isExtremeFarSaver;
  const showEcosystemAndPilgrims = distanceBand !== 'far';
  const showFusionArcs = !isExtremeFarSaver;

  let instanceMultiplier = 0;
  if (showEcosystemAndPilgrims) {
    if (qualityTier === 'mobile_saver') {
      instanceMultiplier = 0.35;
    } else if (distanceBand === 'medium' || qualityTier === 'balanced') {
      instanceMultiplier = 0.65;
    } else {
      instanceMultiplier = 1.0;
    }
  }

  const activePilgrimCount =
    showEcosystemAndPilgrims && maxPilgrims > 0
      ? Math.max(
          0,
          Math.min(maxPilgrims, Math.round(maxPilgrims * instanceMultiplier)),
        )
      : 0;

  const activeSwarmCount =
    showEcosystemAndPilgrims && maxSwarms > 0
      ? Math.max(
          0,
          Math.min(maxSwarms, Math.round(maxSwarms * instanceMultiplier)),
        )
      : 0;

  const animationStride = qualityTier === 'mobile_saver' ? 2 : 1;

  let estimatedDrawCallBudget = 4; // Base planetary Dao manifestation rings
  if (showAvatarAndDomain) {
    estimatedDrawCallBudget += 3;
  }
  if (showFusionArcs) {
    estimatedDrawCallBudget += 2;
  }
  if (showEcosystemAndPilgrims) {
    estimatedDrawCallBudget += 2; // 2 InstancedMesh calls (pilgrims + swarm)
  }

  if (out) {
    out.distanceBand = distanceBand;
    out.qualityTier = qualityTier;
    out.showManifestations = showManifestations;
    out.showAvatarAndDomain = showAvatarAndDomain;
    out.showEcosystemAndPilgrims = showEcosystemAndPilgrims;
    out.showFusionArcs = showFusionArcs;
    out.activePilgrimCount = activePilgrimCount;
    out.activeSwarmCount = activeSwarmCount;
    out.animationStride = animationStride;
    out.estimatedDrawCallBudget = estimatedDrawCallBudget;
    return out;
  }

  return {
    distanceBand,
    qualityTier,
    showManifestations,
    showAvatarAndDomain,
    showEcosystemAndPilgrims,
    showFusionArcs,
    activePilgrimCount,
    activeSwarmCount,
    animationStride,
    estimatedDrawCallBudget,
  };
}
