import * as THREE from 'three';
import {
  DEFAULT_TERRAIN_CELL_SIZE,
  DEFAULT_TERRAIN_GRID_SIZE,
  LivingTerrainGrid,
  createLivingTerrainGrid,
} from './livingTerrainGridEngine';

export interface TerrainDirtyBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TerrainSyncResult {
  updatedVertexCount: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SyncTerrainMeshRegionParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  dirtyBounds?: TerrainDirtyBounds | null;
}

const DEFAULT_NEUTRAL_VERTEX_R = 0.76;
const DEFAULT_NEUTRAL_VERTEX_G = 0.68;
const DEFAULT_NEUTRAL_VERTEX_B = 0.54;

function resolveSafeCellSize(grid?: LivingTerrainGrid | null): number {
  const raw = grid?.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? raw
    : DEFAULT_TERRAIN_CELL_SIZE;
}

function clampGridCoord(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Deterministic, finite-guarded coordinate mapper that centers the terrain grid around world (0, 0).
 */
export function gridToWorldCoords(
  grid: LivingTerrainGrid,
  x: number,
  z: number,
): { worldX: number; worldZ: number } {
  if (
    !grid ||
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof z !== 'number' ||
    !Number.isFinite(z)
  ) {
    return { worldX: 0, worldZ: 0 };
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width <= 0 || height <= 0) {
    return { worldX: 0, worldZ: 0 };
  }

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const worldX = x * cellSize - halfSpanX;
  const worldZ = z * cellSize - halfSpanZ;

  return {
    worldX: Number.isFinite(worldX) ? worldX : 0,
    worldZ: Number.isFinite(worldZ) ? worldZ : 0,
  };
}

/**
 * Inverse finite-guarded coordinate mapper from world (worldX, worldZ) back to integer grid indices.
 */
export function worldToGridCoords(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
): { x: number; z: number; inBounds: boolean } {
  if (
    !grid ||
    typeof worldX !== 'number' ||
    !Number.isFinite(worldX) ||
    typeof worldZ !== 'number' ||
    !Number.isFinite(worldZ)
  ) {
    return { x: 0, z: 0, inBounds: false };
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width <= 0 || height <= 0) {
    return { x: 0, z: 0, inBounds: false };
  }

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const rawX = (worldX + halfSpanX) / cellSize;
  const rawZ = (worldZ + halfSpanZ) / cellSize;

  if (!Number.isFinite(rawX) || !Number.isFinite(rawZ)) {
    return { x: 0, z: 0, inBounds: false };
  }

  const roundedX = Math.round(rawX);
  const roundedZ = Math.round(rawZ);

  const inBounds =
    rawX >= -0.5 &&
    rawX <= width - 0.5 &&
    rawZ >= -0.5 &&
    rawZ <= height - 0.5 &&
    roundedX >= 0 &&
    roundedX < width &&
    roundedZ >= 0 &&
    roundedZ < height;

  return {
    x: clampGridCoord(roundedX, 0, width - 1),
    z: clampGridCoord(roundedZ, 0, height - 1),
    inBounds,
  };
}

/**
 * Pre-allocates a reusable dynamic Three.js BufferGeometry for a LivingTerrainGrid.
 */
export function createDynamicTerrainGeometry(grid: LivingTerrainGrid): THREE.BufferGeometry {
  const safeGrid =
    grid && (grid.width | 0) > 1 && (grid.height | 0) > 1 && grid.heights
      ? grid
      : createLivingTerrainGrid({
          width: DEFAULT_TERRAIN_GRID_SIZE,
          height: DEFAULT_TERRAIN_GRID_SIZE,
        });

  const width = safeGrid.width | 0;
  const height = safeGrid.height | 0;
  const cellSize = resolveSafeCellSize(safeGrid);
  const vertexCount = width * height;
  const quadCount = (width - 1) * (height - 1);
  const indexCount = quadCount * 6;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);

  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const heights = safeGrid.heights;

  for (let z = 0; z < height; z += 1) {
    const worldZ = z * cellSize - halfSpanZ;
    const rowOffset = z * width;

    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const vOffset = idx * 3;
      const rawH = idx < heights.length ? heights[idx] : 0;
      const safeY = Number.isFinite(rawH) ? rawH : 0;

      positions[vOffset] = x * cellSize - halfSpanX;
      positions[vOffset + 1] = safeY;
      positions[vOffset + 2] = worldZ;

      normals[vOffset] = 0;
      normals[vOffset + 1] = 1;
      normals[vOffset + 2] = 0;

      colors[vOffset] = DEFAULT_NEUTRAL_VERTEX_R;
      colors[vOffset + 1] = DEFAULT_NEUTRAL_VERTEX_G;
      colors[vOffset + 2] = DEFAULT_NEUTRAL_VERTEX_B;
    }
  }

  const indices =
    vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  let writePtr = 0;

  for (let z = 0; z < height - 1; z += 1) {
    const row0 = z * width;
    const row1 = (z + 1) * width;

    for (let x = 0; x < width - 1; x += 1) {
      const i00 = row0 + x;
      const i10 = row0 + x + 1;
      const i01 = row1 + x;
      const i11 = row1 + x + 1;

      // Counter-clockwise winding when viewed from +Y so vertex normals point upwards (+Y)
      indices[writePtr] = i00;
      indices[writePtr + 1] = i01;
      indices[writePtr + 2] = i10;
      indices[writePtr + 3] = i10;
      indices[writePtr + 4] = i01;
      indices[writePtr + 5] = i11;
      writePtr += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();

  const positionAttr = new THREE.Float32BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);

  const normalAttr = new THREE.Float32BufferAttribute(normals, 3);
  normalAttr.setUsage(THREE.DynamicDrawUsage);

  const colorAttr = new THREE.Float32BufferAttribute(colors, 3);
  colorAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('position', positionAttr);
  geometry.setAttribute('normal', normalAttr);
  geometry.setAttribute('color', colorAttr);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}

function writeTerrainSyncResult(
  outResult: TerrainSyncResult | undefined,
  updatedVertexCount: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): TerrainSyncResult {
  if (outResult) {
    outResult.updatedVertexCount = updatedVertexCount;
    outResult.minX = minX;
    outResult.maxX = maxX;
    outResult.minZ = minZ;
    outResult.maxZ = maxZ;
    return outResult;
  }
  return { updatedVertexCount, minX, maxX, minZ, maxZ };
}

/**
 * Zero-allocation partial region height updater that writes grid.heights directly into
 * the existing position Float32Array inside dirtyBounds.
 */
export function syncTerrainMeshRegion(
  params: SyncTerrainMeshRegionParams,
  outResult?: TerrainSyncResult,
): TerrainSyncResult {
  const geometry = params?.geometry;
  const grid = params?.grid;

  if (!geometry || !grid || !grid.heights) {
    return writeTerrainSyncResult(outResult, 0, 0, -1, 0, -1);
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (width <= 0 || height <= 0 || grid.heights.length < cellCount) {
    return writeTerrainSyncResult(outResult, 0, 0, -1, 0, -1);
  }

  const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!positionAttr || !(positionAttr.array instanceof Float32Array)) {
    return writeTerrainSyncResult(outResult, 0, 0, -1, 0, -1);
  }

  const posArray = positionAttr.array;
  if (posArray.length < cellCount * 3) {
    return writeTerrainSyncResult(outResult, 0, 0, -1, 0, -1);
  }

  const dirty = params.dirtyBounds;
  let minX = 0;
  let maxX = width - 1;
  let minZ = 0;
  let maxZ = height - 1;

  if (dirty != null) {
    const rawMinX =
      typeof dirty.minX === 'number' && Number.isFinite(dirty.minX)
        ? Math.floor(dirty.minX)
        : 0;
    const rawMaxX =
      typeof dirty.maxX === 'number' && Number.isFinite(dirty.maxX)
        ? Math.ceil(dirty.maxX)
        : width - 1;
    const rawMinZ =
      typeof dirty.minZ === 'number' && Number.isFinite(dirty.minZ)
        ? Math.floor(dirty.minZ)
        : 0;
    const rawMaxZ =
      typeof dirty.maxZ === 'number' && Number.isFinite(dirty.maxZ)
        ? Math.ceil(dirty.maxZ)
        : height - 1;

    const orderedMinX = Math.min(rawMinX, rawMaxX);
    const orderedMaxX = Math.max(rawMinX, rawMaxX);
    const orderedMinZ = Math.min(rawMinZ, rawMaxZ);
    const orderedMaxZ = Math.max(rawMinZ, rawMaxZ);

    if (
      orderedMaxX < 0 ||
      orderedMinX >= width ||
      orderedMaxZ < 0 ||
      orderedMinZ >= height
    ) {
      return writeTerrainSyncResult(outResult, 0, 0, -1, 0, -1);
    }

    minX = clampGridCoord(orderedMinX, 0, width - 1);
    maxX = clampGridCoord(orderedMaxX, 0, width - 1);
    minZ = clampGridCoord(orderedMinZ, 0, height - 1);
    maxZ = clampGridCoord(orderedMaxZ, 0, height - 1);
  }

  const heights = grid.heights;
  let updatedVertexCount = 0;

  for (let z = minZ; z <= maxZ; z += 1) {
    const rowOffset = z * width;
    for (let x = minX; x <= maxX; x += 1) {
      const idx = rowOffset + x;
      const rawH = heights[idx];
      posArray[idx * 3 + 1] = Number.isFinite(rawH) ? rawH : 0;
      updatedVertexCount += 1;
    }
  }

  if (updatedVertexCount > 0) {
    positionAttr.needsUpdate = true;
  }

  return writeTerrainSyncResult(outResult, updatedVertexCount, minX, maxX, minZ, maxZ);
}

export const DEFAULT_TERRAIN_SKIRT_BOTTOM_Y = -3.8;

const SKIRT_TOP_RGB: readonly [number, number, number] = [0.34, 0.37, 0.38];
const SKIRT_BOTTOM_RGB: readonly [number, number, number] = [0.11, 0.14, 0.17];

/**
 * Builds a closed, rocky 4-sided perimeter Terrain Skirt + underside bedrock cap
 * around a LivingTerrainGrid so the outer corners never appear floating or sliced in void.
 * Pure, deterministic, finite-guarded.
 */
export function createTerrainSkirtGeometry(
  grid: LivingTerrainGrid,
  bottomY = DEFAULT_TERRAIN_SKIRT_BOTTOM_Y,
): THREE.BufferGeometry {
  const safeGrid =
    grid && (grid.width | 0) > 1 && (grid.height | 0) > 1 && grid.heights
      ? grid
      : createLivingTerrainGrid({
          width: DEFAULT_TERRAIN_GRID_SIZE,
          height: DEFAULT_TERRAIN_GRID_SIZE,
        });

  const width = safeGrid.width | 0;
  const height = safeGrid.height | 0;
  const cellSize = resolveSafeCellSize(safeGrid);
  const safeBottomY = Number.isFinite(bottomY) ? Math.min(bottomY, -0.25) : DEFAULT_TERRAIN_SKIRT_BOTTOM_Y;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const heights = safeGrid.heights;

  // Perimeter ring count: north (width) + east (height) + south (width) + west (height)
  const perimeterCount = width * 2 + height * 2;
  // Each perimeter vertex has a top (terrain edge) + bottom (bedrock base) vertex, plus 4 bottom cap corners
  const wallVertexCount = perimeterCount * 2;
  const totalVertexCount = wallVertexCount + 4;
  const positions = new Float32Array(totalVertexCount * 3);
  const colors = new Float32Array(totalVertexCount * 3);

  const wallQuadCount = (width - 1) * 2 + (height - 1) * 2;
  const indexCount = wallQuadCount * 6 + 6;
  const indices =
    totalVertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  let vCursor = 0;
  let iCursor = 0;

  const pushSideWall = (
    sampleCount: number,
    getGridXY: (step: number) => readonly [number, number],
    outwardX: number,
    outwardZ: number,
  ): void => {
    const startVertex = vCursor;
    const baseFlare = cellSize * 0.22;
    for (let s = 0; s < sampleCount; s += 1) {
      const [gx, gz] = getGridXY(s);
      const idx = gz * width + gx;
      const rawH = idx < heights.length ? heights[idx] : 0;
      const safeTopY = Number.isFinite(rawH) ? rawH : 0;
      const wx = gx * cellSize - halfSpanX;
      const wz = gz * cellSize - halfSpanZ;

      // Subtle deterministic rock strata variation
      const strataTint = 0.92 + Math.sin(gx * 0.85 + gz * 1.15) * 0.08;

      // Top vertex (flush with terrain perimeter)
      const topOff = vCursor * 3;
      positions[topOff] = wx;
      positions[topOff + 1] = safeTopY;
      positions[topOff + 2] = wz;
      colors[topOff] = SKIRT_TOP_RGB[0] * strataTint;
      colors[topOff + 1] = SKIRT_TOP_RGB[1] * strataTint;
      colors[topOff + 2] = SKIRT_TOP_RGB[2] * strataTint;
      vCursor += 1;

      // Bottom bedrock vertex (gently flared outward for grounded geological slab silhouette)
      const botOff = vCursor * 3;
      positions[botOff] = wx + outwardX * baseFlare;
      positions[botOff + 1] = safeBottomY;
      positions[botOff + 2] = wz + outwardZ * baseFlare;
      colors[botOff] = SKIRT_BOTTOM_RGB[0] * strataTint;
      colors[botOff + 1] = SKIRT_BOTTOM_RGB[1] * strataTint;
      colors[botOff + 2] = SKIRT_BOTTOM_RGB[2] * strataTint;
      vCursor += 1;
    }

    for (let s = 0; s < sampleCount - 1; s += 1) {
      const t0 = startVertex + s * 2;
      const b0 = t0 + 1;
      const t1 = t0 + 2;
      const b1 = t0 + 3;

      indices[iCursor] = t0;
      indices[iCursor + 1] = t1;
      indices[iCursor + 2] = b0;
      indices[iCursor + 3] = t1;
      indices[iCursor + 4] = b1;
      indices[iCursor + 5] = b0;
      iCursor += 6;
    }
  };

  // Winding ordered clockwise around perimeter when viewed from +Y so every wall faces outward
  // 1. North edge (z = 0, x: 0 -> width - 1, outward normal -Z)
  pushSideWall(width, (s) => [s, 0], 0, -1);
  // 2. East edge (x = width - 1, z: 0 -> height - 1, outward normal +X)
  pushSideWall(height, (s) => [width - 1, s], 1, 0);
  // 3. South edge (z = height - 1, x: width - 1 -> 0, outward normal +Z)
  pushSideWall(width, (s) => [width - 1 - s, height - 1], 0, 1);
  // 4. West edge (x = 0, z: height - 1 -> 0, outward normal -X)
  pushSideWall(height, (s) => [0, height - 1 - s], -1, 0);

  // Underside bedrock cap closing the bottom of the slab
  const capStart = vCursor;
  const baseFlare = cellSize * 0.22;
  const minX = -halfSpanX - baseFlare;
  const maxX = halfSpanX + baseFlare;
  const minZ = -halfSpanZ - baseFlare;
  const maxZ = halfSpanZ + baseFlare;
  const capCorners: ReadonlyArray<readonly [number, number]> = [
    [minX, minZ],
    [maxX, minZ],
    [maxX, maxZ],
    [minX, maxZ],
  ];
  for (let c = 0; c < 4; c += 1) {
    const off = vCursor * 3;
    positions[off] = capCorners[c][0];
    positions[off + 1] = safeBottomY;
    positions[off + 2] = capCorners[c][1];
    colors[off] = SKIRT_BOTTOM_RGB[0];
    colors[off + 1] = SKIRT_BOTTOM_RGB[1];
    colors[off + 2] = SKIRT_BOTTOM_RGB[2];
    vCursor += 1;
  }
  indices[iCursor] = capStart;
  indices[iCursor + 1] = capStart + 1;
  indices[iCursor + 2] = capStart + 2;
  indices[iCursor + 3] = capStart;
  indices[iCursor + 4] = capStart + 2;
  indices[iCursor + 5] = capStart + 3;

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.Float32BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}

/**
 * Zero-allocation updater synchronizing the top edge of a Terrain Skirt geometry
 * with updated LivingTerrainGrid perimeter heights.
 */
export function syncTerrainSkirtTopEdge(
  skirtGeometry: THREE.BufferGeometry | null | undefined,
  grid: LivingTerrainGrid | null | undefined,
): number {
  if (!skirtGeometry || !grid || !grid.heights) return 0;
  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width < 2 || height < 2 || grid.heights.length < width * height) return 0;

  const positionAttr = skirtGeometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!positionAttr || !(positionAttr.array instanceof Float32Array)) return 0;

  const posArray = positionAttr.array;
  const perimeterCount = width * 2 + height * 2;
  if (posArray.length < perimeterCount * 2 * 3) return 0;

  const heights = grid.heights;
  let vCursor = 0;

  // 1. North (z = 0, x: 0..width-1)
  for (let x = 0; x < width; x += 1) {
    const h = heights[x];
    posArray[vCursor * 3 + 1] = Number.isFinite(h) ? h : 0;
    vCursor += 2;
  }
  // 2. East (x = width-1, z: 0..height-1)
  for (let z = 0; z < height; z += 1) {
    const h = heights[z * width + (width - 1)];
    posArray[vCursor * 3 + 1] = Number.isFinite(h) ? h : 0;
    vCursor += 2;
  }
  // 3. South (z = height-1, x: width-1..0)
  for (let s = 0; s < width; s += 1) {
    const x = width - 1 - s;
    const h = heights[(height - 1) * width + x];
    posArray[vCursor * 3 + 1] = Number.isFinite(h) ? h : 0;
    vCursor += 2;
  }
  // 4. West (x = 0, z: height-1..0)
  for (let s = 0; s < height; s += 1) {
    const z = height - 1 - s;
    const h = heights[z * width];
    posArray[vCursor * 3 + 1] = Number.isFinite(h) ? h : 0;
    vCursor += 2;
  }

  positionAttr.needsUpdate = true;
  skirtGeometry.computeVertexNormals();
  return perimeterCount;
}

/**
 * Safe GPU memory cleanup helper for dynamic terrain BufferGeometry.
 */
export function disposeDynamicTerrainGeometry(
  geometry?: THREE.BufferGeometry | null,
): void {
  if (!geometry || typeof geometry.dispose !== 'function') {
    return;
  }
  geometry.dispose();
}
