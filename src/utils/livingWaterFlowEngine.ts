import type { LivingTerrainGrid } from './livingTerrainGridEngine';

export const DEFAULT_WATER_FLOW_RATE = 2.4;
export const DEFAULT_WATER_SOURCE_RATE = 1.5;
export const DEFAULT_WATERFALL_HEIGHT_DROP_THRESHOLD = 1;
export const MAX_WATER_DEPTH = 1000;
export const MAX_WATER_DELTA_SEC = 0.25;
const MIN_HEIGHT_DROP = 0.0001;

export interface LivingWaterFlowState {
  readonly width: number;
  readonly height: number;
  waterDepth: Float32Array;
  nextWaterDepth: Float32Array;
  flowAmount: Float32Array;
  waterfallCrownX: Int32Array;
  waterfallCrownZ: Int32Array;
  waterfallLowerCellX: Int32Array;
  waterfallLowerCellZ: Int32Array;
  waterfallCrownCount: number;
  spilloverHeight: Float32Array;
  spilloverAmount: Float32Array;
  sourceMask: Uint8Array;
  sourceRate: Float32Array;
  terrainHeightSnapshot: Float32Array;
  spilloverVisited: Uint8Array;
  spilloverHeapIndices: Int32Array;
  spilloverHeapLevels: Float32Array;
  spilloverHeapSize: number;
  tick: number;
}

export interface StepLivingWaterFlowOptions {
  flowRate?: number;
  maxDeltaSec?: number;
  waterfallHeightDropThreshold?: number;
}

function safeTerrainHeight(grid: LivingTerrainGrid, index: number): number {
  const height = grid.heights[index];
  return Number.isFinite(height) ? height : 0;
}

function spilloverHeapEntryIsLess(
  state: LivingWaterFlowState,
  leftIndex: number,
  rightIndex: number,
): boolean {
  const leftLevel = state.spilloverHeapLevels[leftIndex];
  const rightLevel = state.spilloverHeapLevels[rightIndex];
  return leftLevel < rightLevel || (
    leftLevel === rightLevel &&
    state.spilloverHeapIndices[leftIndex] < state.spilloverHeapIndices[rightIndex]
  );
}

function pushSpilloverHeap(state: LivingWaterFlowState, cellIndex: number, level: number): void {
  let position = state.spilloverHeapSize;
  if (position >= state.spilloverHeapIndices.length) return;
  state.spilloverHeapSize += 1;

  while (position > 0) {
    const parent = (position - 1) >> 1;
    const parentLevel = state.spilloverHeapLevels[parent];
    const parentIndex = state.spilloverHeapIndices[parent];
    if (level > parentLevel || (level === parentLevel && cellIndex >= parentIndex)) break;
    state.spilloverHeapIndices[position] = state.spilloverHeapIndices[parent];
    state.spilloverHeapLevels[position] = state.spilloverHeapLevels[parent];
    position = parent;
  }
  state.spilloverHeapIndices[position] = cellIndex;
  state.spilloverHeapLevels[position] = level;
}

function popSpilloverHeap(state: LivingWaterFlowState): void {
  const last = state.spilloverHeapSize - 1;
  state.spilloverHeapSize = last;
  if (last <= 0) return;

  const cellIndex = state.spilloverHeapIndices[last];
  const level = state.spilloverHeapLevels[last];
  let position = 0;
  while (true) {
    const left = position * 2 + 1;
    if (left >= last) break;
    const right = left + 1;
    const child = right < last && spilloverHeapEntryIsLess(state, right, left) ? right : left;
    const childLevel = state.spilloverHeapLevels[child];
    const childIndex = state.spilloverHeapIndices[child];
    if (level < childLevel || (level === childLevel && cellIndex <= childIndex)) break;
    state.spilloverHeapIndices[position] = childIndex;
    state.spilloverHeapLevels[position] = childLevel;
    position = child;
  }
  state.spilloverHeapIndices[position] = cellIndex;
  state.spilloverHeapLevels[position] = level;
}

function relaxSpilloverNeighbor(
  grid: LivingTerrainGrid,
  state: LivingWaterFlowState,
  currentLevel: number,
  neighborIndex: number,
): void {
  if (state.spilloverVisited[neighborIndex] !== 0) return;
  const candidate = Math.max(currentLevel, safeTerrainHeight(grid, neighborIndex));
  if (candidate >= state.spilloverHeight[neighborIndex]) return;
  state.spilloverHeight[neighborIndex] = candidate;
  pushSpilloverHeap(state, neighborIndex, candidate);
}

/** Rebuilds the minimax terrain escape elevation using preallocated typed-array heap storage. */
export function recomputeLivingWaterSpilloverLevels(
  grid: LivingTerrainGrid,
  state: LivingWaterFlowState,
): boolean {
  if (
    !grid || !state ||
    grid.width !== state.width || grid.height !== state.height ||
    !grid.heights || grid.heights.length < state.width * state.height
  ) {
    return false;
  }

  const width = state.width;
  const height = state.height;
  const cellCount = width * height;
  state.spilloverHeight.fill(Number.POSITIVE_INFINITY);
  state.spilloverVisited.fill(0);
  state.spilloverHeapSize = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      if (x !== 0 && x !== width - 1 && z !== 0 && z !== height - 1) continue;
      const index = rowOffset + x;
      const boundaryHeight = safeTerrainHeight(grid, index);
      state.spilloverHeight[index] = boundaryHeight;
      pushSpilloverHeap(state, index, boundaryHeight);
    }
  }

  while (state.spilloverHeapSize > 0) {
    const currentIndex = state.spilloverHeapIndices[0];
    const currentLevel = state.spilloverHeapLevels[0];
    popSpilloverHeap(state);
    if (
      state.spilloverVisited[currentIndex] !== 0 ||
      currentLevel !== state.spilloverHeight[currentIndex]
    ) continue;
    state.spilloverVisited[currentIndex] = 1;

    const x = currentIndex % width;
    const z = (currentIndex / width) | 0;
    if (x > 0) relaxSpilloverNeighbor(grid, state, currentLevel, currentIndex - 1);
    if (x + 1 < width) relaxSpilloverNeighbor(grid, state, currentLevel, currentIndex + 1);
    if (z > 0) relaxSpilloverNeighbor(grid, state, currentLevel, currentIndex - width);
    if (z + 1 < height) relaxSpilloverNeighbor(grid, state, currentLevel, currentIndex + width);
  }

  for (let index = 0; index < cellCount; index += 1) {
    state.terrainHeightSnapshot[index] = safeTerrainHeight(grid, index);
  }
  return true;
}

function terrainHeightsChanged(grid: LivingTerrainGrid, state: LivingWaterFlowState): boolean {
  const cellCount = state.width * state.height;
  for (let index = 0; index < cellCount; index += 1) {
    if (safeTerrainHeight(grid, index) !== state.terrainHeightSnapshot[index]) return true;
  }
  return false;
}

export function getLivingWaterSpilloverHeight(
  state: LivingWaterFlowState,
  x: number,
  z: number,
): number | null {
  const index = getIndex(state, x, z);
  if (index < 0 || !Number.isFinite(state.spilloverHeight[index])) return null;
  return state.spilloverHeight[index];
}

export function isLivingWaterSpilling(
  state: LivingWaterFlowState,
  x: number,
  z: number,
): boolean {
  const index = getIndex(state, x, z);
  return index >= 0 && state.spilloverAmount[index] > MIN_HEIGHT_DROP;
}

export function createLivingWaterFlowState(grid: LivingTerrainGrid): LivingWaterFlowState {
  const width = Number.isFinite(grid?.width) ? Math.max(0, Math.trunc(grid.width)) : 0;
  const height = Number.isFinite(grid?.height) ? Math.max(0, Math.trunc(grid.height)) : 0;
  const cellCount = width * height;
  const heapCapacity = Math.max(1, cellCount * 5 + 1);

  const state: LivingWaterFlowState = {
    width,
    height,
    waterDepth: new Float32Array(cellCount),
    nextWaterDepth: new Float32Array(cellCount),
    flowAmount: new Float32Array(cellCount),
    waterfallCrownX: new Int32Array(cellCount * 4),
    waterfallCrownZ: new Int32Array(cellCount * 4),
    waterfallLowerCellX: new Int32Array(cellCount * 4),
    waterfallLowerCellZ: new Int32Array(cellCount * 4),
    waterfallCrownCount: 0,
    spilloverHeight: new Float32Array(cellCount),
    spilloverAmount: new Float32Array(cellCount),
    sourceMask: new Uint8Array(cellCount),
    sourceRate: new Float32Array(cellCount),
    terrainHeightSnapshot: new Float32Array(cellCount),
    spilloverVisited: new Uint8Array(cellCount),
    spilloverHeapIndices: new Int32Array(heapCapacity),
    spilloverHeapLevels: new Float32Array(heapCapacity),
    spilloverHeapSize: 0,
    tick: 0,
  };

  recomputeLivingWaterSpilloverLevels(grid, state);
  return state;
}

function getIndex(state: LivingWaterFlowState, x: number, z: number): number {
  if (!Number.isInteger(x) || !Number.isInteger(z)) return -1;
  if (x < 0 || z < 0 || x >= state.width || z >= state.height) return -1;
  return z * state.width + x;
}

function sanitizeDepth(depth: number): number {
  if (!Number.isFinite(depth) || depth <= 0) return 0;
  return Math.min(MAX_WATER_DEPTH, depth);
}

function recordWaterfallCrown(
  state: LivingWaterFlowState,
  sourceX: number,
  sourceZ: number,
  lowerX: number,
  lowerZ: number,
): void {
  const index = state.waterfallCrownCount;
  if (index >= state.waterfallCrownX.length) return;
  state.waterfallCrownX[index] = sourceX;
  state.waterfallCrownZ[index] = sourceZ;
  state.waterfallLowerCellX[index] = lowerX;
  state.waterfallLowerCellZ[index] = lowerZ;
  state.waterfallCrownCount = index + 1;
}

export function setLivingWaterDepth(
  state: LivingWaterFlowState,
  x: number,
  z: number,
  depth: number,
): boolean {
  const index = getIndex(state, x, z);
  if (index < 0 || !Number.isFinite(depth)) return false;
  state.waterDepth[index] = sanitizeDepth(depth);
  return true;
}

export function setLivingWaterSource(
  state: LivingWaterFlowState,
  x: number,
  z: number,
  rate = DEFAULT_WATER_SOURCE_RATE,
): boolean {
  const index = getIndex(state, x, z);
  if (index < 0 || !Number.isFinite(rate) || rate < 0) return false;
  state.sourceMask[index] = 1;
  state.sourceRate[index] = Math.min(MAX_WATER_DEPTH, rate);
  return true;
}

export function clearLivingWaterSource(
  state: LivingWaterFlowState,
  x: number,
  z: number,
): boolean {
  const index = getIndex(state, x, z);
  if (index < 0) return false;
  state.sourceMask[index] = 0;
  state.sourceRate[index] = 0;
  return true;
}

function resolveFlowFraction(flowRate: number, deltaSec: number): number {
  const safeRate = Number.isFinite(flowRate) && flowRate > 0 ? Math.min(flowRate, 100) : DEFAULT_WATER_FLOW_RATE;
  return 1 - Math.exp(-safeRate * deltaSec);
}

/** Advances one deterministic cellular-flow tick without allocating inside the cell loop. */
export function stepLivingWaterFlow(
  grid: LivingTerrainGrid,
  state: LivingWaterFlowState,
  deltaSec: number,
  options?: StepLivingWaterFlowOptions,
): boolean {
  if (
    !grid ||
    !state ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    !grid.heights ||
    grid.heights.length < state.width * state.height ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return false;
  }

  const rawMaxDelta = options?.maxDeltaSec;
  const maxDeltaSec = Number.isFinite(rawMaxDelta) && (rawMaxDelta as number) > 0
    ? Math.min(MAX_WATER_DELTA_SEC, rawMaxDelta as number)
    : MAX_WATER_DELTA_SEC;
  const dt = Math.min(deltaSec, maxDeltaSec);
  const flowFraction = resolveFlowFraction(options?.flowRate ?? DEFAULT_WATER_FLOW_RATE, dt);
  const rawWaterfallThreshold = options?.waterfallHeightDropThreshold;
  const waterfallThreshold = Number.isFinite(rawWaterfallThreshold) && (rawWaterfallThreshold as number) > 0
    ? rawWaterfallThreshold as number
    : DEFAULT_WATERFALL_HEIGHT_DROP_THRESHOLD;
  const width = state.width;
  const height = state.height;
  const cellCount = width * height;
  const terrainHeights = grid.heights;
  const water = state.waterDepth;
  const nextWater = state.nextWaterDepth;
  const flow = state.flowAmount;
  const spilloverAmount = state.spilloverAmount;

  if (terrainHeightsChanged(grid, state) && !recomputeLivingWaterSpilloverLevels(grid, state)) {
    return false;
  }

  nextWater.set(water);
  flow.fill(0);
  spilloverAmount.fill(0);
  state.waterfallCrownCount = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const index = rowOffset + x;
      const sourceHeight = safeTerrainHeight(grid, index);
      const availableWater = sanitizeDepth(water[index]);
      const sourceSurface = sourceHeight + availableWater;

      if (availableWater > 0 && flowFraction > 0) {
        let totalDrop = 0;
        let dropLeft = 0;
        let dropRight = 0;
        let dropUp = 0;
        let dropDown = 0;

        if (x > 0) {
          const neighborHeight = safeTerrainHeight(grid, index - 1);
          if (sourceHeight - neighborHeight >= waterfallThreshold) {
            recordWaterfallCrown(state, x, z, x - 1, z);
          }
          const neighborSurface = neighborHeight + sanitizeDepth(water[index - 1]);
          dropLeft = sourceSurface - neighborSurface;
          if (dropLeft > MIN_HEIGHT_DROP) totalDrop += dropLeft;
          else dropLeft = 0;
        }
        if (x + 1 < width) {
          const neighborHeight = safeTerrainHeight(grid, index + 1);
          if (sourceHeight - neighborHeight >= waterfallThreshold) {
            recordWaterfallCrown(state, x, z, x + 1, z);
          }
          const neighborSurface = neighborHeight + sanitizeDepth(water[index + 1]);
          dropRight = sourceSurface - neighborSurface;
          if (dropRight > MIN_HEIGHT_DROP) totalDrop += dropRight;
          else dropRight = 0;
        }
        if (z > 0) {
          const neighborHeight = safeTerrainHeight(grid, index - width);
          if (sourceHeight - neighborHeight >= waterfallThreshold) {
            recordWaterfallCrown(state, x, z, x, z - 1);
          }
          const neighborSurface = neighborHeight + sanitizeDepth(water[index - width]);
          dropUp = sourceSurface - neighborSurface;
          if (dropUp > MIN_HEIGHT_DROP) totalDrop += dropUp;
          else dropUp = 0;
        }
        if (z + 1 < height) {
          const neighborHeight = safeTerrainHeight(grid, index + width);
          if (sourceHeight - neighborHeight >= waterfallThreshold) {
            recordWaterfallCrown(state, x, z, x, z + 1);
          }
          const neighborSurface = neighborHeight + sanitizeDepth(water[index + width]);
          dropDown = sourceSurface - neighborSurface;
          if (dropDown > MIN_HEIGHT_DROP) totalDrop += dropDown;
          else dropDown = 0;
        }

        if (totalDrop > 0) {
          const movedWater = availableWater * flowFraction;
          const spilloverLevel = state.spilloverHeight[index];
          if (dropLeft > 0) {
            const amount = movedWater * (dropLeft / totalDrop);
            nextWater[index - 1] += amount;
            if (sourceSurface > spilloverLevel + MIN_HEIGHT_DROP &&
                state.spilloverHeight[index - 1] + MIN_HEIGHT_DROP < spilloverLevel) {
              spilloverAmount[index] += amount;
            }
          }
          if (dropRight > 0) {
            const amount = movedWater * (dropRight / totalDrop);
            nextWater[index + 1] += amount;
            if (sourceSurface > spilloverLevel + MIN_HEIGHT_DROP &&
                state.spilloverHeight[index + 1] + MIN_HEIGHT_DROP < spilloverLevel) {
              spilloverAmount[index] += amount;
            }
          }
          if (dropUp > 0) {
            const amount = movedWater * (dropUp / totalDrop);
            nextWater[index - width] += amount;
            if (sourceSurface > spilloverLevel + MIN_HEIGHT_DROP &&
                state.spilloverHeight[index - width] + MIN_HEIGHT_DROP < spilloverLevel) {
              spilloverAmount[index] += amount;
            }
          }
          if (dropDown > 0) {
            const amount = movedWater * (dropDown / totalDrop);
            nextWater[index + width] += amount;
            if (sourceSurface > spilloverLevel + MIN_HEIGHT_DROP &&
                state.spilloverHeight[index + width] + MIN_HEIGHT_DROP < spilloverLevel) {
              spilloverAmount[index] += amount;
            }
          }
          nextWater[index] -= movedWater;
          flow[index] = movedWater;
        }
      }

      if (state.sourceMask[index] !== 0) {
        nextWater[index] += state.sourceRate[index] * dt;
      }
    }
  }

  for (let index = 0; index < cellCount; index += 1) {
    nextWater[index] = sanitizeDepth(nextWater[index]);
  }

  water.set(nextWater);
  state.tick += 1;
  return true;
}