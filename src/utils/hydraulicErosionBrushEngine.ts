/**
 * Pure, Deterministic, Zero-Allocation Particle-Based Hydraulic Erosion Brush Engine
 * (inspired by `tessapower/hydraulic-erosion`).
 *
 * Designed specifically for mobile touch-drag sculpting inside «تکوین: معمار سیارات»:
 * - Zero external runtime imports, zero `window`/`document`/`WebGL` dependencies.
 * - Zero heap allocations inside `applyHydraulicErosionBrush` (uses pre-allocated scratch buffers).
 * - Deterministic Mulberry32 PRNG keyed from stroke coordinates & optional explicit seed.
 * - Strict `Number.isFinite` guards, height bounds clamping, and village safe-zone locking.
 * - Exact touched-cell tracking so the 5-step Undo stack restores every single droplet path cell
 *   (including downhill gullies and alluvial deposition fans outside the brush radius).
 */

export type HydraulicErosionBrushSizeId = 'small' | 'medium' | 'large';

export const HYDRAULIC_EROSION_VILLAGE_BLOCKED_FA = 'حریم دهکده محفوظ است' as const;

export const HYDRAULIC_EROSION_DROPLET_COUNTS: Readonly<Record<HydraulicErosionBrushSizeId, number>> =
  Object.freeze({
    small: 28,
    medium: 52,
    large: 85,
  });

export interface HydraulicErosionParams {
  /** Droplet directional inertia [0..0.95]. Higher values carve longer smooth gullies. */
  readonly inertia: number;
  /** Multiplier converting slope × speed × water into sediment carrying capacity. */
  readonly sedimentCapacityFactor: number;
  /** Minimum carrying capacity even on gentle slopes. */
  readonly minSedimentCapacity: number;
  /** Fraction of unused capacity carved from soil per step [0.01..1]. */
  readonly erodeSpeed: number;
  /** Fraction of excess sediment deposited per step [0.01..1]. */
  readonly depositSpeed: number;
  /** Fraction of droplet water evaporated each step [0.005..0.5]. */
  readonly evaporateSpeed: number;
  /** Gravity acceleration constant used to update droplet speed. */
  readonly gravity: number;
  /** Initial droplet water volume. */
  readonly initialWater: number;
  /** Initial droplet speed. */
  readonly initialSpeed: number;
  /** Maximum steps a single droplet may travel downhill. */
  readonly maxLifetimeSteps: number;
  /** Hard cap on height removed at a single step (prevents artificial holes). */
  readonly maxStepErode: number;
  /** Hard cap on cumulative moisture boost added to a single cell per stroke. */
  readonly moistureGainPerStep: number;
  /** Maximum moisture ceiling achievable through erosion wetting [0..1]. */
  readonly maxErosionMoisture: number;
}

export const DEFAULT_HYDRAULIC_EROSION_PARAMS: Readonly<HydraulicErosionParams> = Object.freeze({
  inertia: 0.25,
  sedimentCapacityFactor: 4.5,
  minSedimentCapacity: 0.012,
  erodeSpeed: 0.34,
  depositSpeed: 0.32,
  evaporateSpeed: 0.032,
  gravity: 4.0,
  initialWater: 1.0,
  initialSpeed: 1.0,
  maxLifetimeSteps: 22,
  maxStepErode: 0.16,
  moistureGainPerStep: 0.085,
  maxErosionMoisture: 0.88,
});

export interface HydraulicErosionBrushGrid {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly minHeight: number;
  readonly maxHeight: number;
  readonly heights: Float32Array;
}

export interface HydraulicErosionBrushMoisture {
  readonly moisture: Float32Array;
}

export interface HydraulicErosionScratch {
  capacity: number;
  stamp: number;
  touchedStamp: Int32Array;
  touchedIndices: Int32Array;
  prevHeights: Float32Array;
  prevMoisture: Float32Array;
  lastTouchedCount: number;
}

export interface ApplyHydraulicErosionBrushInput {
  readonly grid: HydraulicErosionBrushGrid;
  readonly moisture?: HydraulicErosionBrushMoisture | null;
  readonly simX: number;
  readonly simZ: number;
  readonly radiusSim: number;
  readonly brushSize?: HydraulicErosionBrushSizeId;
  readonly strength?: number;
  readonly deltaSec?: number;
  readonly isLowQuality?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly seed?: number;
  readonly params?: Partial<HydraulicErosionParams>;
  /** Hard safe-zone lock callback: return true for village core or building footprints. */
  readonly isProtectedVillageCore?: (simX: number, simZ: number) => boolean;
  /** Optional caller-owned scratch pool; defaults to shared module-level pool. */
  readonly scratch?: HydraulicErosionScratch | null;
}

export interface ApplyHydraulicErosionBrushResult {
  readonly modified: boolean;
  readonly blockedBySafeZone: boolean;
  readonly feedbackFa: string | null;
  readonly dropletsSimulated: number;
  readonly stepsExecuted: number;
  readonly touchedCellCount: number;
  readonly totalErodedVolume: number;
  readonly totalDepositedVolume: number;
  readonly maxErosionDepth: number;
  readonly maxDepositionHeight: number;
  readonly moistureBoostedCells: number;
  readonly seedUsed: number;
  /** Pre-allocated scratch snapshot valid until the next brush invocation using the same scratch. */
  readonly scratch: HydraulicErosionScratch;
}

const DEFAULT_SCRATCH_CAPACITY = 4096; // Supports grids up to 64×64 without resizing
const EPS = 1e-6;

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeBrushSize(value: unknown): HydraulicErosionBrushSizeId {
  if (value === 'small' || value === 'medium' || value === 'large') return value;
  return 'medium';
}

/**
 * Computes deterministic 32-bit seed from coordinates, brush size, and optional salt.
 */
export function computeHydraulicErosionSeed(
  simX: number,
  simZ: number,
  brushSize: HydraulicErosionBrushSizeId,
  explicitSeed?: number,
): number {
  if (typeof explicitSeed === 'number' && Number.isFinite(explicitSeed)) {
    return (Math.floor(explicitSeed) ^ 0x9e3779b9) >>> 0;
  }
  const qx = Math.round(clampFinite(simX, -1000, 1000, 0) * 100);
  const qz = Math.round(clampFinite(simZ, -1000, 1000, 0) * 100);
  const sizeCode = brushSize === 'small' ? 11 : brushSize === 'large' ? 37 : 23;
  let h = (Math.imul(qx, 374761393) + Math.imul(qz, 668265263) + Math.imul(sizeCode, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h === 0 ? 0x6d2b79f5 : h;
}

/**
 * Resolves droplet count honoring brush size and low-quality / Auto-Lite thermal budget.
 */
export function resolveHydraulicErosionDropletCount(
  brushSize: HydraulicErosionBrushSizeId,
  isLowQuality = false,
): number {
  const safeSize = sanitizeBrushSize(brushSize);
  const base = HYDRAULIC_EROSION_DROPLET_COUNTS[safeSize];
  if (isLowQuality) {
    return Math.max(8, Math.floor(base * 0.5));
  }
  return base;
}

/**
 * Allocates a reusable scratch pool for zero-allocation erosion strokes.
 */
export function createHydraulicErosionScratch(
  cellCount = DEFAULT_SCRATCH_CAPACITY,
): HydraulicErosionScratch {
  const cap = Math.max(64, Math.floor(clampFinite(cellCount, 64, 65536, DEFAULT_SCRATCH_CAPACITY)));
  return {
    capacity: cap,
    stamp: 0,
    touchedStamp: new Int32Array(cap),
    touchedIndices: new Int32Array(cap),
    prevHeights: new Float32Array(cap),
    prevMoisture: new Float32Array(cap),
    lastTouchedCount: 0,
  };
}

let sharedScratchPool: HydraulicErosionScratch = createHydraulicErosionScratch(DEFAULT_SCRATCH_CAPACITY);

/**
 * Resets and clears the shared module scratch buffers deterministically.
 */
export function resetHydraulicErosionScratch(scratch: HydraulicErosionScratch = sharedScratchPool): void {
  scratch.touchedStamp.fill(0);
  scratch.touchedIndices.fill(0);
  scratch.prevHeights.fill(0);
  scratch.prevMoisture.fill(0);
  scratch.stamp = 0;
  scratch.lastTouchedCount = 0;
}

function ensureScratchCapacity(scratch: HydraulicErosionScratch, requiredCells: number): void {
  if (scratch.capacity >= requiredCells) return;
  const nextCap = Math.max(requiredCells, scratch.capacity * 2);
  scratch.capacity = nextCap;
  scratch.stamp = 0;
  scratch.touchedStamp = new Int32Array(nextCap);
  scratch.touchedIndices = new Int32Array(nextCap);
  scratch.prevHeights = new Float32Array(nextCap);
  scratch.prevMoisture = new Float32Array(nextCap);
  scratch.lastTouchedCount = 0;
}

function nextStamp(scratch: HydraulicErosionScratch): number {
  if (scratch.stamp >= 0x7fffffff - 1) {
    scratch.touchedStamp.fill(0);
    scratch.stamp = 1;
  } else {
    scratch.stamp += 1;
  }
  return scratch.stamp;
}

/**
 * Executes a single particle-based hydraulic erosion brush stroke in-place.
 *
 * Strictly zero heap allocations inside the droplet loop.
 * Protects village core & buildings via `isProtectedVillageCore` and clamps all heights
 * strictly within `[grid.minHeight, grid.maxHeight]`.
 */
export function applyHydraulicErosionBrush(
  input: ApplyHydraulicErosionBrushInput,
): ApplyHydraulicErosionBrushResult {
  const { grid } = input;
  const scratch = input.scratch ?? sharedScratchPool;
  const width = Math.max(0, Math.floor(grid?.width ?? 0));
  const height = Math.max(0, Math.floor(grid?.height ?? 0));
  const cellCount = width * height;
  const heights = grid?.heights;
  const moistureArr = input.moisture?.moisture ?? null;
  const moistureLen = moistureArr ? moistureArr.length : 0;
  const brushSize = sanitizeBrushSize(input.brushSize);
  const safeSimX = clampFinite(input.simX, -500, 500, 0);
  const safeSimZ = clampFinite(input.simZ, -500, 500, 0);
  const seedUsed = computeHydraulicErosionSeed(safeSimX, safeSimZ, brushSize, input.seed);

  if (width < 2 || height < 2 || !heights || heights.length < cellCount) {
    scratch.lastTouchedCount = 0;
    return {
      modified: false,
      blockedBySafeZone: false,
      feedbackFa: null,
      dropletsSimulated: 0,
      stepsExecuted: 0,
      touchedCellCount: 0,
      totalErodedVolume: 0,
      totalDepositedVolume: 0,
      maxErosionDepth: 0,
      maxDepositionHeight: 0,
      moistureBoostedCells: 0,
      seedUsed,
      scratch,
    };
  }

  // Hard Village Safe-Zone lock on brush center
  const isProtected = input.isProtectedVillageCore;
  const hasSafeZone = typeof isProtected === 'function';
  if (hasSafeZone && isProtected(safeSimX, safeSimZ)) {
    scratch.lastTouchedCount = 0;
    return {
      modified: false,
      blockedBySafeZone: true,
      feedbackFa: HYDRAULIC_EROSION_VILLAGE_BLOCKED_FA,
      dropletsSimulated: 0,
      stepsExecuted: 0,
      touchedCellCount: 0,
      totalErodedVolume: 0,
      totalDepositedVolume: 0,
      maxErosionDepth: 0,
      maxDepositionHeight: 0,
      moistureBoostedCells: 0,
      seedUsed,
      scratch,
    };
  }

  ensureScratchCapacity(scratch, cellCount);
  const stamp = nextStamp(scratch);
  scratch.lastTouchedCount = 0;

  const touchedStamp = scratch.touchedStamp;
  const touchedIndices = scratch.touchedIndices;
  const prevHeights = scratch.prevHeights;
  const prevMoisture = scratch.prevMoisture;
  let touchedCount = 0;

  const cellSize = grid.cellSize > 0 && Number.isFinite(grid.cellSize) ? grid.cellSize : 1;
  const minH = Number.isFinite(grid.minHeight) ? grid.minHeight : -12;
  const maxH = Number.isFinite(grid.maxHeight) && grid.maxHeight > minH ? grid.maxHeight : minH + 36;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const radiusSim = clampFinite(input.radiusSim, 0.75, 6.0, 1.8);
  const radiusCells = radiusSim / cellSize;
  const strengthScale = clampFinite(input.strength, 0.25, 3.2, 1.8) / 1.8;
  const dtScale = clampFinite(input.deltaSec, 0.016, 0.25, 0.14) / 0.14;
  const strokePower = clampRange(strengthScale * (0.65 + dtScale * 0.35), 0.25, 2.0);

  const isLow = Boolean(input.isLowQuality);
  const isReduced = Boolean(input.prefersReducedMotion);
  const dropletCount = resolveHydraulicErosionDropletCount(brushSize, isLow || isReduced);

  const pOverrides = input.params;
  const inertia = clampFinite(pOverrides?.inertia, 0, 0.92, DEFAULT_HYDRAULIC_EROSION_PARAMS.inertia);
  const oneMinusInertia = 1 - inertia;
  const capacityFactor = clampFinite(
    pOverrides?.sedimentCapacityFactor,
    0.5,
    16,
    DEFAULT_HYDRAULIC_EROSION_PARAMS.sedimentCapacityFactor,
  );
  const minCapacity = clampFinite(
    pOverrides?.minSedimentCapacity,
    0.001,
    0.5,
    DEFAULT_HYDRAULIC_EROSION_PARAMS.minSedimentCapacity,
  );
  const erodeSpeed =
    clampFinite(pOverrides?.erodeSpeed, 0.02, 0.95, DEFAULT_HYDRAULIC_EROSION_PARAMS.erodeSpeed) *
    strokePower;
  const depositSpeed = clampFinite(
    pOverrides?.depositSpeed,
    0.02,
    0.95,
    DEFAULT_HYDRAULIC_EROSION_PARAMS.depositSpeed,
  );
  const evapKeep =
    1 -
    clampFinite(
      pOverrides?.evaporateSpeed,
      0.005,
      0.4,
      DEFAULT_HYDRAULIC_EROSION_PARAMS.evaporateSpeed,
    );
  const gravity = clampFinite(pOverrides?.gravity, 0.5, 16, DEFAULT_HYDRAULIC_EROSION_PARAMS.gravity);
  const initialWater = clampFinite(
    pOverrides?.initialWater,
    0.2,
    4,
    DEFAULT_HYDRAULIC_EROSION_PARAMS.initialWater,
  );
  const initialSpeed = clampFinite(
    pOverrides?.initialSpeed,
    0.2,
    4,
    DEFAULT_HYDRAULIC_EROSION_PARAMS.initialSpeed,
  );
  const maxLifetimeBase = Math.floor(
    clampFinite(pOverrides?.maxLifetimeSteps, 8, 32, DEFAULT_HYDRAULIC_EROSION_PARAMS.maxLifetimeSteps),
  );
  const maxSteps = isLow ? Math.min(18, maxLifetimeBase) : maxLifetimeBase;
  const maxStepErode =
    clampFinite(pOverrides?.maxStepErode, 0.02, 0.5, DEFAULT_HYDRAULIC_EROSION_PARAMS.maxStepErode) *
    strokePower;
  const moistureGain =
    moistureArr != null
      ? clampFinite(
          pOverrides?.moistureGainPerStep,
          0,
          0.35,
          DEFAULT_HYDRAULIC_EROSION_PARAMS.moistureGainPerStep,
        ) * Math.min(1.4, Math.max(0.5, strokePower))
      : 0;
  const depositMoistureGain = moistureGain * 0.65;
  const maxMoisture = clampFinite(
    pOverrides?.maxErosionMoisture,
    0.1,
    1,
    DEFAULT_HYDRAULIC_EROSION_PARAMS.maxErosionMoisture,
  );

  // Sanitize any non-finite height/moisture values once outside the droplet loop (strict NaN/Inf guard)
  for (let i = 0; i < cellCount; i += 1) {
    const hv = heights[i];
    if (!(hv >= minH && hv <= maxH)) {
      heights[i] = hv === hv ? (hv < minH ? minH : maxH) : minH;
    }
  }
  if (moistureArr) {
    for (let i = 0; i < moistureLen; i += 1) {
      const mv = moistureArr[i];
      if (!(mv >= 0 && mv <= 1)) {
        moistureArr[i] = mv === mv ? (mv < 0 ? 0 : 1) : 0;
      }
    }
  }

  const centerGx = (safeSimX + halfSpanX) / cellSize;
  const centerGz = (safeSimZ + halfSpanZ) / cellSize;
  const maxBoundX = width - 1.001;
  const maxBoundZ = height - 1.001;
  const widthMinus1 = width - 1;
  const heightMinus1 = height - 1;
  const twoPi = Math.PI * 2;
  const hasMoisture = moistureArr !== null && moistureGain > 0;

  // Compact helper keeping mutation + pre-stroke undo recording fast and inlineable
  const applyDeltaCorner = (idx: number, delta: number, isDeposit: boolean): number => {
    const curH = heights[idx];
    let nextH = isDeposit ? curH + delta : curH - delta;
    if (nextH < minH) nextH = minH;
    else if (nextH > maxH) nextH = maxH;
    const realDelta = isDeposit ? nextH - curH : curH - nextH;
    if (realDelta <= EPS) return 0;
    if (touchedStamp[idx] !== stamp) {
      touchedStamp[idx] = stamp;
      prevHeights[idx] = curH;
      prevMoisture[idx] = moistureArr && idx < moistureLen ? moistureArr[idx] : 0;
      touchedIndices[touchedCount] = idx;
      touchedCount += 1;
    }
    heights[idx] = nextH;
    return realDelta;
  };

  const applyMoistureCorner = (idx: number, weight: number, gain: number): number => {
    if (!moistureArr || idx >= moistureLen || weight <= 0.01) return 0;
    const mCur = moistureArr[idx];
    if (mCur >= maxMoisture) return 0;
    let mNext = mCur + gain * weight;
    if (mNext > maxMoisture) mNext = maxMoisture;
    if (mNext <= mCur + EPS) return 0;
    if (touchedStamp[idx] !== stamp) {
      touchedStamp[idx] = stamp;
      prevHeights[idx] = heights[idx];
      prevMoisture[idx] = mCur;
      touchedIndices[touchedCount] = idx;
      touchedCount += 1;
    }
    moistureArr[idx] = mNext;
    return 1;
  };

  let rng = seedUsed >>> 0;
  let stepsExecuted = 0;
  let totalErodedVolume = 0;
  let totalDepositedVolume = 0;
  let moistureBoostedCells = 0;
  let anyHeightChanged = false;

  for (let d = 0; d < dropletCount; d += 1) {
    rng = (rng + 0x6d2b79f5) >>> 0;
    let t = Math.imul(rng ^ (rng >>> 15), rng | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const angle = (((t ^ (t >>> 14)) >>> 0) * (1 / 4294967296)) * twoPi;

    rng = (rng + 0x6d2b79f5) >>> 0;
    t = Math.imul(rng ^ (rng >>> 15), rng | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const rad = Math.sqrt(((t ^ (t >>> 14)) >>> 0) * (1 / 4294967296)) * radiusCells;

    let posX = centerGx + Math.cos(angle) * rad;
    let posZ = centerGz + Math.sin(angle) * rad;

    if (posX < 0 || posX > maxBoundX || posZ < 0 || posZ > maxBoundZ) continue;
    if (hasSafeZone && isProtected(posX * cellSize - halfSpanX, posZ * cellSize - halfSpanZ)) {
      continue;
    }

    let dirX = 0;
    let dirZ = 0;
    let speed = initialSpeed;
    let water = initialWater;
    let sediment = 0;

    for (let step = 0; step < maxSteps; step += 1) {
      const nodeX = posX | 0;
      const nodeZ = posZ | 0;
      if (nodeX < 0 || nodeX >= widthMinus1 || nodeZ < 0 || nodeZ >= heightMinus1) break;

      const ox = posX - nodeX;
      const oz = posZ - nodeZ;
      const oneMinusOx = 1 - ox;
      const oneMinusOz = 1 - oz;

      const iNW = nodeZ * width + nodeX;
      const iNE = iNW + 1;
      const iSW = iNW + width;
      const iSE = iSW + 1;

      const hNW = heights[iNW];
      const hNE = heights[iNE];
      const hSW = heights[iSW];
      const hSE = heights[iSE];

      const gradX = (hNE - hNW) * oneMinusOz + (hSE - hSW) * oz;
      const gradZ = (hSW - hNW) * oneMinusOx + (hSE - hNE) * ox;
      const wNW = oneMinusOx * oneMinusOz;
      const wNE = ox * oneMinusOz;
      const wSW = oneMinusOx * oz;
      const wSE = ox * oz;
      const curHeight = hNW * wNW + hNE * wNE + hSW * wSW + hSE * wSE;

      dirX = dirX * inertia - gradX * oneMinusInertia;
      dirZ = dirZ * inertia - gradZ * oneMinusInertia;
      const dirLenSq = dirX * dirX + dirZ * dirZ;
      if (dirLenSq < 1e-12) {
        rng = (rng + 0x6d2b79f5) >>> 0;
        t = Math.imul(rng ^ (rng >>> 15), rng | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        const rndAng = (((t ^ (t >>> 14)) >>> 0) * (1 / 4294967296)) * twoPi;
        dirX = Math.cos(rndAng);
        dirZ = Math.sin(rndAng);
      } else {
        const invLen = 1 / Math.sqrt(dirLenSq);
        dirX *= invLen;
        dirZ *= invLen;
      }

      const newPosX = posX + dirX;
      const newPosZ = posZ + dirZ;
      if (newPosX < 0 || newPosX > maxBoundX || newPosZ < 0 || newPosZ > maxBoundZ) break;

      if (
        hasSafeZone &&
        isProtected(newPosX * cellSize - halfSpanX, newPosZ * cellSize - halfSpanZ)
      ) {
        break;
      }

      const nNodeX = newPosX | 0;
      const nNodeZ = newPosZ | 0;
      const nox = newPosX - nNodeX;
      const noz = newPosZ - nNodeZ;
      const nIdxNW = nNodeZ * width + nNodeX;
      const newHeight =
        heights[nIdxNW] * (1 - nox) * (1 - noz) +
        heights[nIdxNW + 1] * nox * (1 - noz) +
        heights[nIdxNW + width] * (1 - nox) * noz +
        heights[nIdxNW + width + 1] * nox * noz;

      const deltaHeight = newHeight - curHeight;
      const capCandidate = -deltaHeight * speed * water * capacityFactor;
      const sedimentCapacity = capCandidate > minCapacity ? capCandidate : minCapacity;

      let pNW = false;
      let pNE = false;
      let pSW = false;
      let pSE = false;
      if (hasSafeZone) {
        const wx0 = nodeX * cellSize - halfSpanX;
        const wz0 = nodeZ * cellSize - halfSpanZ;
        const wx1 = wx0 + cellSize;
        const wz1 = wz0 + cellSize;
        pNW = isProtected(wx0, wz0);
        pNE = isProtected(wx1, wz0);
        pSW = isProtected(wx0, wz1);
        pSE = isProtected(wx1, wz1);
      }

      if (sediment > sedimentCapacity || deltaHeight > 0) {
        const rawDeposit =
          deltaHeight > 0
            ? deltaHeight < sediment
              ? deltaHeight
              : sediment
            : (sediment - sedimentCapacity) * depositSpeed;
        if (rawDeposit > EPS) {
          let applied = 0;
          if (!pNW && rawDeposit * wNW > EPS) applied += applyDeltaCorner(iNW, rawDeposit * wNW, true);
          if (!pNE && rawDeposit * wNE > EPS) applied += applyDeltaCorner(iNE, rawDeposit * wNE, true);
          if (!pSW && rawDeposit * wSW > EPS) applied += applyDeltaCorner(iSW, rawDeposit * wSW, true);
          if (!pSE && rawDeposit * wSE > EPS) applied += applyDeltaCorner(iSE, rawDeposit * wSE, true);
          if (applied > 0) {
            anyHeightChanged = true;
            sediment = sediment > applied ? sediment - applied : 0;
            totalDepositedVolume += applied;
          }
        }
        if (hasMoisture) {
          if (!pNW) moistureBoostedCells += applyMoistureCorner(iNW, wNW, depositMoistureGain);
          if (!pNE) moistureBoostedCells += applyMoistureCorner(iNE, wNE, depositMoistureGain);
          if (!pSW) moistureBoostedCells += applyMoistureCorner(iSW, wSW, depositMoistureGain);
          if (!pSE) moistureBoostedCells += applyMoistureCorner(iSE, wSE, depositMoistureGain);
        }
      } else {
        const capErode = (sedimentCapacity - sediment) * erodeSpeed;
        const slopeCap = -deltaHeight > 0.002 ? -deltaHeight * 0.99 : 0.002;
        let rawErode = capErode < slopeCap ? capErode : slopeCap;
        if (rawErode > maxStepErode) rawErode = maxStepErode;
        if (rawErode > EPS) {
          let applied = 0;
          if (!pNW && rawErode * wNW > EPS) applied += applyDeltaCorner(iNW, rawErode * wNW, false);
          if (!pNE && rawErode * wNE > EPS) applied += applyDeltaCorner(iNE, rawErode * wNE, false);
          if (!pSW && rawErode * wSW > EPS) applied += applyDeltaCorner(iSW, rawErode * wSW, false);
          if (!pSE && rawErode * wSE > EPS) applied += applyDeltaCorner(iSE, rawErode * wSE, false);
          if (applied > 0) {
            anyHeightChanged = true;
            sediment += applied;
            totalErodedVolume += applied;
          }
        }
        if (hasMoisture) {
          if (!pNW) moistureBoostedCells += applyMoistureCorner(iNW, wNW, moistureGain);
          if (!pNE) moistureBoostedCells += applyMoistureCorner(iNE, wNE, moistureGain);
          if (!pSW) moistureBoostedCells += applyMoistureCorner(iSW, wSW, moistureGain);
          if (!pSE) moistureBoostedCells += applyMoistureCorner(iSE, wSE, moistureGain);
        }
      }

      const speedSq = speed * speed - deltaHeight * gravity;
      if (speedSq > 0.01) {
        const nextSpeed = Math.sqrt(speedSq);
        speed = nextSpeed < 8.0 ? nextSpeed : 8.0;
      } else {
        speed = 0.1;
      }
      water *= evapKeep;
      posX = newPosX;
      posZ = newPosZ;
      stepsExecuted += 1;
      if (water < 0.02) break;
    }
  }

  scratch.lastTouchedCount = touchedCount;

  let maxErosionDepth = 0;
  let maxDepositionHeight = 0;
  for (let i = 0; i < touchedCount; i += 1) {
    const idx = touchedIndices[i];
    const diff = heights[idx] - prevHeights[idx];
    if (diff < -maxErosionDepth) maxErosionDepth = -diff;
    if (diff > maxDepositionHeight) maxDepositionHeight = diff;
  }

  return {
    modified: anyHeightChanged || moistureBoostedCells > 0,
    blockedBySafeZone: false,
    feedbackFa: null,
    dropletsSimulated: dropletCount,
    stepsExecuted,
    touchedCellCount: touchedCount,
    totalErodedVolume,
    totalDepositedVolume,
    maxErosionDepth,
    maxDepositionHeight,
    moistureBoostedCells,
    seedUsed,
    scratch,
  };
}
