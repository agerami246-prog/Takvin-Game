import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import {
  sampleBilinearTerrainHeight,
  sampleBilinearWaterSurfaceY,
} from './terraformingPreviewZoning';

const MATRIX_ELEMENT_COUNT = 16;
const MIN_WATERFALL_DROP = 0.0001;
const MAX_SPOUT_SCRATCH_CANDIDATES = 128;

export const WATERFALL_RIBBON_LENGTH_SEGMENTS = 18;
export const WATERFALL_RIBBON_WIDTH_SEGMENTS = 6;
export const WATERFALL_SURFACE_OFFSET_MIN = 0.06;
export const WATERFALL_SURFACE_OFFSET_MAX = 0.12;
export const MAX_CASCADE_WAYPOINTS = 5;

// Pre-allocated scratch buffers for zero-allocation spout selection & cascade tracing
const _spoutScores = new Float32Array(MAX_SPOUT_SCRATCH_CANDIDATES);
const _spoutCandidateIdx = new Int32Array(MAX_SPOUT_SCRATCH_CANDIDATES);
const _selectedSpoutIndices = new Int32Array(MAX_SPOUT_SCRATCH_CANDIDATES);

const _cascadeCellX = new Int32Array(MAX_CASCADE_WAYPOINTS);
const _cascadeCellZ = new Int32Array(MAX_CASCADE_WAYPOINTS);
const _waypointWorldX = new Float32Array(MAX_CASCADE_WAYPOINTS + 2);
const _waypointWorldZ = new Float32Array(MAX_CASCADE_WAYPOINTS + 2);
const _waypointTerrainY = new Float32Array(MAX_CASCADE_WAYPOINTS + 2);
const _waypointArcLen = new Float32Array(MAX_CASCADE_WAYPOINTS + 2);

const _sampleCenterX = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);
const _sampleCenterZ = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);
const _sampleFwdX = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);
const _sampleFwdZ = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);
const _sampleCenterGroundY = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);
const _sampleCrestFoam = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);
const _sampleLipArch = new Float32Array(WATERFALL_RIBBON_LENGTH_SEGMENTS + 1);

export interface WriteWaterfallRibbonOptions {
  /** Optional cap on distinct waterfall spouts (e.g. 2-3 natural cliff spillways). */
  maxSpouts?: number;
  /** Minimum grid-cell spacing between selected spouts when `maxSpouts` is set. */
  minSpoutSpacingCells?: number;
  /** Optional ribbon width multiplier relative to cellSize (default 1.1). */
  ribbonWidthScale?: number;
  /** Optional outward forward offset (in cellSize multiples) along fall direction to keep ribbon clear of cliff rock. */
  cliffForwardOffset?: number;
  /** Optional extra vertical overlap (in world units) added to dropHeight for seamless crown-to-plunge continuity. */
  verticalOverlap?: number;
}

export interface WaterfallPlungeInfo {
  active: boolean;
  plungeX: number;
  plungeY: number;
  plungeZ: number;
  crestX: number;
  crestY: number;
  crestZ: number;
  yaw: number;
  tierCount: number;
}

export interface WriteCurvedWaterfallRibbonOptions {
  ribbonWidthScale?: number;
  surfaceOffsetMin?: number;
  surfaceOffsetMax?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Selects up to `maxSpouts` highest-discharge, spatially separated waterfall crown indices
 * directly into `outIndices` with zero heap allocations.
 */
export function selectDistinctWaterfallSpoutIndices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  outIndices: Int32Array,
  maxSpouts: number,
  minSpacingCells = 2,
): number {
  if (
    !grid ||
    !flow ||
    !outIndices ||
    outIndices.length <= 0 ||
    grid.width !== flow.width ||
    grid.height !== flow.height ||
    !Number.isFinite(maxSpouts) ||
    maxSpouts <= 0
  ) {
    return 0;
  }

  const width = grid.width;
  const height = grid.height;
  const requestedCount = Number.isFinite(flow.waterfallCrownCount)
    ? Math.max(0, Math.floor(flow.waterfallCrownCount))
    : 0;
  const sourceCapacity = Math.min(
    flow.waterfallCrownX.length,
    flow.waterfallCrownZ.length,
    flow.waterfallLowerCellX.length,
    flow.waterfallLowerCellZ.length,
    MAX_SPOUT_SCRATCH_CANDIDATES,
  );
  const candidateLimit = Math.min(requestedCount, sourceCapacity);
  const targetCount = Math.min(Math.floor(maxSpouts), outIndices.length, candidateLimit);
  if (targetCount <= 0) return 0;

  let validCount = 0;
  for (let i = 0; i < candidateLimit; i += 1) {
    const cx = flow.waterfallCrownX[i];
    const cz = flow.waterfallCrownZ[i];
    const lx = flow.waterfallLowerCellX[i];
    const lz = flow.waterfallLowerCellZ[i];
    if (
      cx < 0 || cz < 0 || lx < 0 || lz < 0 ||
      cx >= width || lx >= width || cz >= height || lz >= height
    ) {
      continue;
    }
    const cIdx = cz * width + cx;
    const lIdx = lz * width + lx;
    const ch = grid.heights[cIdx];
    const lh = grid.heights[lIdx];
    if (!Number.isFinite(ch) || !Number.isFinite(lh) || ch - lh <= MIN_WATERFALL_DROP) {
      continue;
    }
    const depth = cIdx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[cIdx])
      ? Math.max(0, flow.waterDepth[cIdx])
      : 0;
    const drop = ch - lh;
    _spoutCandidateIdx[validCount] = i;
    _spoutScores[validCount] = drop * (0.35 + depth * 3.2);
    validCount += 1;
  }

  if (validCount <= 0) return 0;

  // Deterministic in-place insertion sort by descending score (tiny N, zero allocation)
  for (let i = 1; i < validCount; i += 1) {
    const keyIdx = _spoutCandidateIdx[i];
    const keyScore = _spoutScores[i];
    let j = i - 1;
    while (j >= 0 && _spoutScores[j] < keyScore) {
      _spoutCandidateIdx[j + 1] = _spoutCandidateIdx[j];
      _spoutScores[j + 1] = _spoutScores[j];
      j -= 1;
    }
    _spoutCandidateIdx[j + 1] = keyIdx;
    _spoutScores[j + 1] = keyScore;
  }

  const safeSpacing = Number.isFinite(minSpacingCells) && minSpacingCells > 0 ? minSpacingCells : 0;
  const minDistSq = safeSpacing * safeSpacing;

  let selected = 0;
  for (let i = 0; i < validCount && selected < targetCount; i += 1) {
    const cand = _spoutCandidateIdx[i];
    const cx = flow.waterfallCrownX[cand];
    const cz = flow.waterfallCrownZ[cand];

    let tooClose = false;
    if (minDistSq > 0) {
      for (let s = 0; s < selected; s += 1) {
        const prev = outIndices[s];
        const dx = flow.waterfallCrownX[prev] - cx;
        const dz = flow.waterfallCrownZ[prev] - cz;
        if (dx * dx + dz * dz < minDistSq) {
          tooClose = true;
          break;
        }
      }
    }
    if (!tooClose) {
      outIndices[selected] = cand;
      selected += 1;
    }
  }

  return selected;
}

export function disposeWaterfallRibbonResources(
  geometryOrGeometries: THREE.BufferGeometry | readonly THREE.BufferGeometry[],
  materialOrMaterials: THREE.Material | readonly THREE.Material[],
  textureOrTextures?: THREE.Texture | readonly THREE.Texture[] | null,
): void {
  if (Array.isArray(geometryOrGeometries)) {
    for (let i = 0; i < geometryOrGeometries.length; i += 1) {
      geometryOrGeometries[i]?.dispose();
    }
  } else {
    (geometryOrGeometries as THREE.BufferGeometry)?.dispose();
  }

  if (Array.isArray(materialOrMaterials)) {
    for (let i = 0; i < materialOrMaterials.length; i += 1) {
      materialOrMaterials[i]?.dispose();
    }
  } else {
    (materialOrMaterials as THREE.Material)?.dispose();
  }

  if (textureOrTextures) {
    if (Array.isArray(textureOrTextures)) {
      for (let i = 0; i < textureOrTextures.length; i += 1) {
        textureOrTextures[i]?.dispose();
      }
    } else {
      (textureOrTextures as THREE.Texture)?.dispose();
    }
  }
}

/**
 * Procedural RGBA DataTexture featuring elongated vertical turquoise-white water streaks
 * and a smooth lateral alpha fade to zero at u -> 0 and u -> 1 (eliminating hard rectangular borders).
 */
export function createWaterfallFlowTexture(width = 128, height = 256): THREE.DataTexture {
  const safeW = Number.isFinite(width) && width >= 8 ? Math.floor(width) : 128;
  const safeH = Number.isFinite(height) && height >= 16 ? Math.floor(height) : 256;
  const pixels = new Uint8Array(safeW * safeH * 4);

  for (let y = 0; y < safeH; y += 1) {
    const vNorm = y / safeH;
    const vAngle = vNorm * Math.PI * 2;
    for (let x = 0; x < safeW; x += 1) {
      const uNorm = x / (safeW - 1);
      // Smooth cubic lateral taper reaching exact 0 at u=0 and u=1
      const edgeTaper = smoothstep(0.0, 0.24, uNorm) * smoothstep(1.0, 0.76, uNorm);
      const bodyEnvelope = Math.pow(Math.sin(uNorm * Math.PI), 1.35);
      const lateralAlpha = edgeTaper * bodyEnvelope;

      // Elongated, vertically periodic flowing water filaments (zero seam across RepeatWrapping)
      const wobble = Math.sin(vAngle + uNorm * 9.0) * 0.035 + Math.cos(vAngle * 2.0 - uNorm * 13.0) * 0.02;
      const uWarped = uNorm + wobble;
      const streakA = 0.5 + 0.5 * Math.sin(uWarped * Math.PI * 10.0 + Math.sin(vAngle) * 0.45);
      const streakB = 0.5 + 0.5 * Math.sin(uWarped * Math.PI * 18.0 + 1.2 + Math.cos(vAngle * 2.0) * 0.55);
      const streakC = 0.5 + 0.5 * Math.cos(uWarped * Math.PI * 28.0 - 0.6 + Math.sin(vAngle * 3.0) * 0.4);

      const filament = Math.pow(streakA, 1.5) * 0.48 + Math.pow(streakB, 2.2) * 0.34 + Math.pow(streakC, 2.6) * 0.18;
      const flowPulse = 0.5 + 0.5 * Math.sin(vAngle * 2.0 + uNorm * Math.PI * 4.0);
      const centerCore = Math.exp(-Math.pow((uNorm - 0.5) * 2.45, 2)) * 0.24;
      const luminance = clamp(0.42 + filament * 0.46 + flowPulse * 0.08 + centerCore, 0, 1);

      // Gentle cyan-turquoise body with soft white-foam veins (capped safely below overexposed white)
      const whiteFoamHighlight = Math.pow(clamp(filament * 1.12 - 0.28, 0, 1), 1.6);
      const r = Math.round(clamp(108 + luminance * 94 + whiteFoamHighlight * 34, 0, 238));
      const g = Math.round(clamp(198 + luminance * 42 + whiteFoamHighlight * 14, 0, 248));
      const b = Math.round(clamp(218 + luminance * 30 + whiteFoamHighlight * 8, 0, 252));
      const alpha = x === 0 || x === safeW - 1
        ? 0
        : Math.round(clamp((138 + luminance * 92 + whiteFoamHighlight * 20) * lateralAlpha, 0, 236));

      const offset = (y * safeW + x) * 4;
      pixels[offset] = r;
      pixels[offset + 1] = g;
      pixels[offset + 2] = b;
      pixels[offset + 3] = alpha;
    }
  }

  const texture = new THREE.DataTexture(
    pixels,
    safeW,
    safeH,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1.8);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Procedural soft radial splash-ring foam DataTexture with zero hard borders and
 * gentle organic foam breakup for lake plunge collars.
 */
export function createWaterfallSplashRingTexture(size = 128): THREE.DataTexture {
  const safeSize = Number.isFinite(size) && size >= 16 ? Math.floor(size) : 128;
  const pixels = new Uint8Array(safeSize * safeSize * 4);
  const half = (safeSize - 1) * 0.5;

  for (let y = 0; y < safeSize; y += 1) {
    for (let x = 0; x < safeSize; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);

      // Concentric soft foam band peaking around r = 0.58 and fading to 0 at r -> 0.96
      const outerFade = smoothstep(0.98, 0.56, r);
      const innerRing = smoothstep(0.16, 0.46, r);
      const innerWash = smoothstep(0.5, 0.0, r) * 0.28;
      const breakup =
        0.78 +
        0.14 * Math.sin(angle * 7.0 + r * 8.0) +
        0.08 * Math.cos(angle * 13.0 - r * 5.0);
      const foamStrength = clamp((outerFade * innerRing + innerWash * outerFade) * breakup, 0, 1);

      const offset = (y * safeSize + x) * 4;
      pixels[offset] = Math.round(205 + foamStrength * 34);
      pixels[offset + 1] = Math.round(234 + foamStrength * 16);
      pixels[offset + 2] = Math.round(244 + foamStrength * 10);
      pixels[offset + 3] = r >= 0.98 ? 0 : Math.round(foamStrength * 195);
    }
  }

  const texture = new THREE.DataTexture(
    pixels,
    safeSize,
    safeSize,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Pre-allocates a reusable curved ribbon BufferGeometry with at least 12 longitudinal
 * and 5 lateral segments, plus `aRibbonMask` (x = endFade, y = crestFoam).
 */
export function createCurvedWaterfallRibbonGeometry(
  lengthSegments = WATERFALL_RIBBON_LENGTH_SEGMENTS,
  widthSegments = WATERFALL_RIBBON_WIDTH_SEGMENTS,
): THREE.BufferGeometry {
  const safeLen = Number.isFinite(lengthSegments) && lengthSegments >= 12
    ? Math.floor(lengthSegments)
    : WATERFALL_RIBBON_LENGTH_SEGMENTS;
  const safeWid = Number.isFinite(widthSegments) && widthSegments >= 5
    ? Math.floor(widthSegments)
    : WATERFALL_RIBBON_WIDTH_SEGMENTS;

  const cols = safeWid + 1;
  const rows = safeLen + 1;
  const vertexCount = rows * cols;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const ribbonMask = new Float32Array(vertexCount * 2);
  const indices = new Uint16Array(safeLen * safeWid * 6);

  for (let i = 0; i < rows; i += 1) {
    const v = i / safeLen;
    for (let j = 0; j < cols; j += 1) {
      const u = j / safeWid;
      const idx = i * cols + j;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;
      normals[idx * 3 + 1] = 1;
      ribbonMask[idx * 2] = 1;
      ribbonMask[idx * 2 + 1] = 0;
    }
  }

  let ptr = 0;
  for (let i = 0; i < safeLen; i += 1) {
    for (let j = 0; j < safeWid; j += 1) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices[ptr] = a;
      indices[ptr + 1] = c;
      indices[ptr + 2] = b;
      indices[ptr + 3] = b;
      indices[ptr + 4] = c;
      indices[ptr + 5] = d;
      ptr += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.Float32BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.Float32BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  const maskAttr = new THREE.Float32BufferAttribute(ribbonMask, 2);
  maskAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('normal', normAttr);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aRibbonMask', maskAttr);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.userData.lengthSegments = safeLen;
  geometry.userData.widthSegments = safeWid;
  return geometry;
}

/**
 * Traces downstream rock ledges & plunge basin cells from a waterfall crown with zero allocations.
 * Returns the number of traced grid cells written to `_cascadeCellX` / `_cascadeCellZ`.
 */
function traceCascadeCells(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  spoutIndex: number,
): number {
  const width = grid.width;
  const height = grid.height;
  if (
    spoutIndex < 0 ||
    spoutIndex >= flow.waterfallCrownX.length ||
    spoutIndex >= flow.waterfallLowerCellX.length
  ) {
    return 0;
  }

  const cx = flow.waterfallCrownX[spoutIndex];
  const cz = flow.waterfallCrownZ[spoutIndex];
  const lx = flow.waterfallLowerCellX[spoutIndex];
  const lz = flow.waterfallLowerCellZ[spoutIndex];

  if (
    cx < 0 || cz < 0 || lx < 0 || lz < 0 ||
    cx >= width || lx >= width || cz >= height || lz >= height
  ) {
    return 0;
  }

  const ch = grid.heights[cz * width + cx];
  const lh = grid.heights[lz * width + lx];
  if (!Number.isFinite(ch) || !Number.isFinite(lh) || ch - lh <= MIN_WATERFALL_DROP) {
    return 0;
  }

  _cascadeCellX[0] = cx;
  _cascadeCellZ[0] = cz;
  _cascadeCellX[1] = lx;
  _cascadeCellZ[1] = lz;
  let count = 2;

  const baseDx = lx - cx;
  const baseDz = lz - cz;
  const baseLen = Math.hypot(baseDx, baseDz) || 1;
  const dirX = baseDx / baseLen;
  const dirZ = baseDz / baseLen;

  let curX = lx;
  let curZ = lz;
  let curH = lh;

  while (count < MAX_CASCADE_WAYPOINTS) {
    const curDepth = curZ * width + curX < flow.waterDepth.length
      ? flow.waterDepth[curZ * width + curX]
      : 0;
    if (Number.isFinite(curDepth) && curDepth >= 0.24) {
      break;
    }

    let bestX = -1;
    let bestZ = -1;
    let bestScore = -1e9;
    let bestH = curH;

    for (let dir = 0; dir < 4; dir += 1) {
      const nx = dir === 0 ? curX - 1 : dir === 1 ? curX + 1 : curX;
      const nz = dir === 2 ? curZ - 1 : dir === 3 ? curZ + 1 : curZ;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;

      let visited = false;
      for (let v = 0; v < count; v += 1) {
        if (_cascadeCellX[v] === nx && _cascadeCellZ[v] === nz) {
          visited = true;
          break;
        }
      }
      if (visited) continue;

      const stepDx = nx - curX;
      const stepDz = nz - curZ;
      const align = stepDx * dirX + stepDz * dirZ;
      if (align < -0.05) continue;

      const nh = grid.heights[nz * width + nx];
      if (!Number.isFinite(nh)) continue;
      const drop = curH - nh;
      if (drop < 0.08) continue;

      const score = drop + align * 0.22;
      if (score > bestScore) {
        bestScore = score;
        bestX = nx;
        bestZ = nz;
        bestH = nh;
      }
    }

    if (bestX < 0) break;
    _cascadeCellX[count] = bestX;
    _cascadeCellZ[count] = bestZ;
    count += 1;
    curX = bestX;
    curZ = bestZ;
    curH = bestH;
  }

  return count;
}

/**
 * Resolves the smoothed world-space polyline waypoints (`_waypointWorldX/Z`) from upper pond lip
 * across cascading ledges to the lake entry surface, returning waypoint count and plunge details.
 */
function buildSmoothedCascadeWaypoints(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  spoutIndex: number,
  outPlunge: WaterfallPlungeInfo,
): number {
  outPlunge.active = false;
  const cellCount = traceCascadeCells(grid, flow, spoutIndex);
  if (cellCount < 2) return 0;

  const width = grid.width;
  const height = grid.height;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const cx0 = _cascadeCellX[0];
  const cz0 = _cascadeCellZ[0];
  const cx1 = _cascadeCellX[1];
  const cz1 = _cascadeCellZ[1];
  const dx0 = cx1 - cx0;
  const dz0 = cz1 - cz0;
  const len0 = Math.hypot(dx0, dz0) || 1;
  const fwdX0 = dx0 / len0;
  const fwdZ0 = dz0 / len0;

  // Waypoint 0: slightly upstream inside the upper pond lip so water bends smoothly over the crest
  const backShift = cellSize * 0.34;
  _waypointWorldX[0] = cx0 * cellSize - halfSpanX - fwdX0 * backShift;
  _waypointWorldZ[0] = cz0 * cellSize - halfSpanZ - fwdZ0 * backShift;
  _waypointTerrainY[0] = sampleBilinearTerrainHeight(grid, _waypointWorldX[0], _waypointWorldZ[0]);

  let wpCount = 1;
  for (let i = 0; i < cellCount; i += 1) {
    const wx = _cascadeCellX[i] * cellSize - halfSpanX;
    const wz = _cascadeCellZ[i] * cellSize - halfSpanZ;
    _waypointWorldX[wpCount] = wx;
    _waypointWorldZ[wpCount] = wz;
    _waypointTerrainY[wpCount] = sampleBilinearTerrainHeight(grid, wx, wz);
    wpCount += 1;
  }

  // Detect lake entry on the final segment so ribbon & splash ring meet the true water surface
  const lastIdx = wpCount - 1;
  const prevIdx = wpCount - 2;
  const lastCellIdx = _cascadeCellZ[cellCount - 1] * width + _cascadeCellX[cellCount - 1];
  const lastDepth = lastCellIdx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[lastCellIdx])
    ? Math.max(0, flow.waterDepth[lastCellIdx])
    : 0;
  const lastTerrainY = _waypointTerrainY[lastIdx];
  const prevTerrainY = _waypointTerrainY[prevIdx];
  const lakeWaterY = lastTerrainY + lastDepth;

  let plungeX = _waypointWorldX[lastIdx];
  let plungeZ = _waypointWorldZ[lastIdx];
  let plungeY = lakeWaterY;

  if (lastDepth >= 0.16 && prevTerrainY > lakeWaterY + 0.04) {
    const crossT = clamp(
      (prevTerrainY - lakeWaterY) / Math.max(0.001, prevTerrainY - lastTerrainY),
      0.18,
      0.86,
    );
    const tipT = clamp(crossT + 0.14, 0.28, 0.95);
    const px = _waypointWorldX[prevIdx];
    const pz = _waypointWorldZ[prevIdx];
    const lx = _waypointWorldX[lastIdx];
    const lz = _waypointWorldZ[lastIdx];
    plungeX = px + (lx - px) * crossT;
    plungeZ = pz + (lz - pz) * crossT;
    plungeY = lakeWaterY;

    // End the ribbon just past the shoreline crossing into the lake surface
    _waypointWorldX[lastIdx] = px + (lx - px) * tipT;
    _waypointWorldZ[lastIdx] = pz + (lz - pz) * tipT;
    _waypointTerrainY[lastIdx] = sampleBilinearTerrainHeight(grid, _waypointWorldX[lastIdx], _waypointWorldZ[lastIdx]);
  } else {
    plungeY = lastTerrainY + Math.min(lastDepth, 0.08);
  }

  // Cumulative XZ arc-length along waypoints
  _waypointArcLen[0] = 0;
  for (let i = 1; i < wpCount; i += 1) {
    const segLen = Math.hypot(
      _waypointWorldX[i] - _waypointWorldX[i - 1],
      _waypointWorldZ[i] - _waypointWorldZ[i - 1],
    );
    _waypointArcLen[i] = _waypointArcLen[i - 1] + Math.max(0.001, segLen);
  }

  outPlunge.active = true;
  outPlunge.plungeX = plungeX;
  outPlunge.plungeY = plungeY;
  outPlunge.plungeZ = plungeZ;
  outPlunge.crestX = _waypointWorldX[1];
  outPlunge.crestY = _waypointTerrainY[1];
  outPlunge.crestZ = _waypointWorldZ[1];
  outPlunge.yaw = Math.atan2(
    _waypointWorldX[lastIdx] - _waypointWorldX[0],
    _waypointWorldZ[lastIdx] - _waypointWorldZ[0],
  );
  outPlunge.tierCount = Math.max(1, cellCount - 1);
  return wpCount;
}

const _tempPlungeInfo: WaterfallPlungeInfo = {
  active: false,
  plungeX: 0,
  plungeY: 0,
  plungeZ: 0,
  crestX: 0,
  crestY: 0,
  crestZ: 0,
  yaw: 0,
  tierCount: 1,
};

/**
 * Queries the downstream cascade plunge point and upper crest position for a spout with zero allocations.
 */
export function resolveWaterfallPlungeInfo(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  spoutIndex: number,
  outInfo: WaterfallPlungeInfo,
): boolean {
  if (!grid || !flow || !outInfo) return false;
  const wpCount = buildSmoothedCascadeWaypoints(grid, flow, spoutIndex, outInfo);
  return wpCount >= 2 && outInfo.active;
}

function sampleCatmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/**
 * Writes a curved, terrain-hugging, cascading waterfall ribbon mesh into a pre-allocated
 * BufferGeometry with ZERO heap allocations. Every slope vertex is locked to
 * `terrainHeight + [0.06, 0.12]`, arching smoothly at the upper lip and tier ledges,
 * and entering the lower lake at a natural plunging angle.
 */
export function writeCurvedWaterfallRibbonGeometry(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  spoutIndex: number,
  geometry: THREE.BufferGeometry,
  options?: WriteCurvedWaterfallRibbonOptions,
): boolean {
  if (!grid || !flow || !geometry) return false;
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const maskAttr = geometry.getAttribute('aRibbonMask') as THREE.BufferAttribute | undefined;
  if (
    !posAttr || !(posAttr.array instanceof Float32Array) ||
    !normAttr || !(normAttr.array instanceof Float32Array) ||
    !maskAttr || !(maskAttr.array instanceof Float32Array)
  ) {
    return false;
  }

  const lengthSegments = typeof geometry.userData.lengthSegments === 'number'
    ? geometry.userData.lengthSegments
    : WATERFALL_RIBBON_LENGTH_SEGMENTS;
  const widthSegments = typeof geometry.userData.widthSegments === 'number'
    ? geometry.userData.widthSegments
    : WATERFALL_RIBBON_WIDTH_SEGMENTS;

  if (lengthSegments > WATERFALL_RIBBON_LENGTH_SEGMENTS) return false;

  const wpCount = buildSmoothedCascadeWaypoints(grid, flow, spoutIndex, _tempPlungeInfo);
  if (wpCount < 2) return false;

  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const widthScale =
    typeof options?.ribbonWidthScale === 'number' &&
    Number.isFinite(options.ribbonWidthScale) &&
    options.ribbonWidthScale > 0
      ? options.ribbonWidthScale
      : 0.78;
  const minOffset =
    typeof options?.surfaceOffsetMin === 'number' && Number.isFinite(options.surfaceOffsetMin)
      ? clamp(options.surfaceOffsetMin, 0.04, 0.15)
      : WATERFALL_SURFACE_OFFSET_MIN;
  const maxOffset =
    typeof options?.surfaceOffsetMax === 'number' && Number.isFinite(options.surfaceOffsetMax)
      ? clamp(options.surfaceOffsetMax, minOffset, 0.16)
      : WATERFALL_SURFACE_OFFSET_MAX;

  const totalArcLen = Math.max(0.001, _waypointArcLen[wpCount - 1]);
  const baseWidth = cellSize * widthScale;

  // 1. Sample smooth centerline positions along the cascade polyline
  for (let i = 0; i <= lengthSegments; i += 1) {
    const v = i / lengthSegments;
    const targetArc = v * totalArcLen;

    let seg = 0;
    while (seg < wpCount - 2 && _waypointArcLen[seg + 1] < targetArc) {
      seg += 1;
    }
    const segStart = _waypointArcLen[seg];
    const segEnd = _waypointArcLen[seg + 1];
    const localT = clamp((targetArc - segStart) / Math.max(0.0001, segEnd - segStart), 0, 1);

    const i0 = Math.max(0, seg - 1);
    const i1 = seg;
    const i2 = Math.min(wpCount - 1, seg + 1);
    const i3 = Math.min(wpCount - 1, seg + 2);

    const cx = sampleCatmullRom(
      _waypointWorldX[i0],
      _waypointWorldX[i1],
      _waypointWorldX[i2],
      _waypointWorldX[i3],
      localT,
    );
    const cz = sampleCatmullRom(
      _waypointWorldZ[i0],
      _waypointWorldZ[i1],
      _waypointWorldZ[i2],
      _waypointWorldZ[i3],
      localT,
    );

    _sampleCenterX[i] = cx;
    _sampleCenterZ[i] = cz;
    _sampleCenterGroundY[i] = sampleBilinearTerrainHeight(grid, cx, cz);
  }

  // 2. Compute smooth horizontal tangents and detect tier crests + plunge foam zones
  for (let i = 0; i <= lengthSegments; i += 1) {
    const prev = Math.max(0, i - 1);
    const next = Math.min(lengthSegments, i + 1);
    const tx = _sampleCenterX[next] - _sampleCenterX[prev];
    const tz = _sampleCenterZ[next] - _sampleCenterZ[prev];
    const tLen = Math.hypot(tx, tz) || 1;
    _sampleFwdX[i] = tx / tLen;
    _sampleFwdZ[i] = tz / tLen;

    const v = i / lengthSegments;
    const yPrev = _sampleCenterGroundY[prev];
    const yCurr = _sampleCenterGroundY[i];
    const yNext = _sampleCenterGroundY[next];
    // Convex lip curvature (positive when slope steepens downward over a rock shelf/crest)
    const slopeAhead = yCurr - yNext;
    const slopeBehind = yPrev - yCurr;
    const convexity = clamp((slopeAhead - slopeBehind) * 1.15, 0, 1);
    // Landing shock foam where a steep fall meets a flatter shelf
    const landing = clamp((slopeBehind - slopeAhead) * 0.95, 0, 1);

    // Upper pond crest band (v ~ 0.12..0.28) + tier ledge foam + lower lake entry foam
    const upperCrest = Math.exp(-Math.pow((v - 0.18) / 0.11, 2)) * 0.85;
    const plungeFoam = smoothstep(0.78, 0.94, v) * 0.72;
    const tierFoam = Math.max(convexity * 0.82, landing * 0.78);

    _sampleCrestFoam[i] = clamp(Math.max(upperCrest, tierFoam, plungeFoam), 0, 1);
    _sampleLipArch[i] = clamp(Math.max(upperCrest, convexity), 0, 1);
  }

  const posArray = posAttr.array;
  const normArray = normAttr.array;
  const maskArray = maskAttr.array;
  const cols = widthSegments + 1;
  const rows = lengthSegments + 1;
  const plungeLakeY = _tempPlungeInfo.plungeY;

  // 3. Populate curved terrain-hugging vertices locked strictly in [terrainHeight + minOffset, terrainHeight + maxOffset]
  for (let i = 0; i < rows; i += 1) {
    const v = i / lengthSegments;
    const cx = _sampleCenterX[i];
    const cz = _sampleCenterZ[i];
    const fx = _sampleFwdX[i];
    const fz = _sampleFwdZ[i];
    const sideX = -fz;
    const sideZ = fx;

    // Natural organic width profile: slightly tapered inside rock notch, gently flaring at ledges & pool entry
    const notchTaper = 0.74 + smoothstep(0.08, 0.55, v) * 0.24 + smoothstep(0.65, 1.0, v) * 0.16;
    const widthHere = baseWidth * notchTaper;
    const endFade = smoothstep(0.0, 0.12, v) * smoothstep(1.0, 0.89, v);
    const rowCrest = _sampleCrestFoam[i];
    const lipArch = _sampleLipArch[i];

    for (let j = 0; j < cols; j += 1) {
      const u = j / widthSegments;
      const lat = (u - 0.5) * widthHere;
      const vx = cx + sideX * lat;
      const vz = cz + sideZ * lat;

      const localTerrainY = sampleBilinearTerrainHeight(grid, vx, vz);
      const localWaterY = sampleBilinearWaterSurfaceY(grid, flow, vx, vz);

      // Gentle lateral cross-arch + crest lip offset strictly within [0.06, 0.12]
      const arch01 = Math.sin(u * Math.PI);
      const offsetRange = maxOffset - minOffset;
      const surfaceOffset = minOffset + offsetRange * clamp(arch01 * 0.62 + lipArch * 0.38, 0, 1);
      let vy = localTerrainY + surfaceOffset;

      // At the very end where waterfall plunges into deeper lagoon water, smoothly meet lake surface
      if (v > 0.82 && localWaterY > localTerrainY + maxOffset) {
        const lakeBlend = smoothstep(0.82, 1.0, v);
        const plungeTargetY = Math.max(localTerrainY + minOffset, plungeLakeY - 0.045 * smoothstep(0.9, 1.0, v));
        vy = vy + (plungeTargetY - vy) * lakeBlend;
      }

      const vIdx = i * cols + j;
      posArray[vIdx * 3] = vx;
      posArray[vIdx * 3 + 1] = Number.isFinite(vy) ? vy : 0;
      posArray[vIdx * 3 + 2] = vz;

      maskArray[vIdx * 2] = endFade;
      maskArray[vIdx * 2 + 1] = clamp(rowCrest * (0.55 + arch01 * 0.45), 0, 1);
    }
  }

  // 4. Compute smooth normals in-place from finite-difference surface tangents (zero heap allocations)
  for (let i = 0; i < rows; i += 1) {
    const iPrev = Math.max(0, i - 1);
    const iNext = Math.min(rows - 1, i + 1);
    for (let j = 0; j < cols; j += 1) {
      const jPrev = Math.max(0, j - 1);
      const jNext = Math.min(cols - 1, j + 1);

      const idxUp = (iPrev * cols + j) * 3;
      const idxDown = (iNext * cols + j) * 3;
      const idxLeft = (i * cols + jPrev) * 3;
      const idxRight = (i * cols + jNext) * 3;

      // Tangent along downstream flow (+v) and lateral (+u)
      const dvx = posArray[idxDown] - posArray[idxUp];
      const dvy = posArray[idxDown + 1] - posArray[idxUp + 1];
      const dvz = posArray[idxDown + 2] - posArray[idxUp + 2];

      const dux = posArray[idxRight] - posArray[idxLeft];
      const duy = posArray[idxRight + 1] - posArray[idxLeft + 1];
      const duz = posArray[idxRight + 2] - posArray[idxLeft + 2];

      // Cross product (dV x dU) points outward/upward away from the cliff face
      let nx = dvy * duz - dvz * duy;
      let ny = dvz * dux - dvx * duz;
      let nz = dvx * duy - dvy * dux;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-6) {
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
      } else {
        nx = 0;
        ny = 1;
        nz = 0;
      }

      const outIdx = (i * cols + j) * 3;
      normArray[outIdx] = nx;
      normArray[outIdx + 1] = ny;
      normArray[outIdx + 2] = nz;
    }
  }

  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
  maskAttr.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return true;
}

/**
 * Selects active distinct spouts and writes curved terrain-hugging geometries for each active ribbon
 * into a pre-allocated pool with zero heap allocations.
 */
export function writeCurvedWaterfallRibbons(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  geometries: readonly THREE.BufferGeometry[],
  options?: WriteWaterfallRibbonOptions,
): number {
  if (!grid || !flow || !geometries || geometries.length === 0) return 0;

  const requestedCount = Number.isFinite(flow.waterfallCrownCount)
    ? Math.max(0, Math.floor(flow.waterfallCrownCount))
    : 0;
  const sourceCapacity = Math.min(
    flow.waterfallCrownX.length,
    flow.waterfallCrownZ.length,
    flow.waterfallLowerCellX.length,
    flow.waterfallLowerCellZ.length,
  );
  const useSpoutCap =
    typeof options?.maxSpouts === 'number' &&
    Number.isFinite(options.maxSpouts) &&
    options.maxSpouts > 0;

  const iterCount = useSpoutCap
    ? selectDistinctWaterfallSpoutIndices(
        grid,
        flow,
        _selectedSpoutIndices,
        Math.min(Math.floor(options!.maxSpouts!), geometries.length),
        options?.minSpoutSpacingCells ?? 2,
      )
    : Math.min(requestedCount, sourceCapacity, geometries.length);

  const ribbonOpts: WriteCurvedWaterfallRibbonOptions = {
    ribbonWidthScale: options?.ribbonWidthScale ?? 0.78,
  };

  let written = 0;
  for (let i = 0; i < iterCount && written < geometries.length; i += 1) {
    const spoutIndex = useSpoutCap ? _selectedSpoutIndices[i] : i;
    if (writeCurvedWaterfallRibbonGeometry(grid, flow, spoutIndex, geometries[written], ribbonOpts)) {
      written += 1;
    }
  }

  return written;
}

/** Writes active waterfall transforms directly into a reusable instance-matrix buffer. */
export function writeWaterfallRibbonMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  options?: WriteWaterfallRibbonOptions,
): number {
  if (!grid || !flow || !matrices || grid.width !== flow.width || grid.height !== flow.height) {
    return 0;
  }

  const width = grid.width;
  const height = grid.height;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const requestedCount = Number.isFinite(flow.waterfallCrownCount)
    ? Math.max(0, Math.floor(flow.waterfallCrownCount))
    : 0;
  const sourceCapacity = Math.min(
    flow.waterfallCrownX.length,
    flow.waterfallCrownZ.length,
    flow.waterfallLowerCellX.length,
    flow.waterfallLowerCellZ.length,
  );

  const useSpoutCap =
    typeof options?.maxSpouts === 'number' &&
    Number.isFinite(options.maxSpouts) &&
    options.maxSpouts > 0;
  const iterCount = useSpoutCap
    ? selectDistinctWaterfallSpoutIndices(
        grid,
        flow,
        _selectedSpoutIndices,
        Math.min(Math.floor(options!.maxSpouts!), capacity),
        options?.minSpoutSpacingCells ?? 2,
      )
    : Math.min(requestedCount, sourceCapacity, capacity);

  const widthScale =
    typeof options?.ribbonWidthScale === 'number' &&
    Number.isFinite(options.ribbonWidthScale) &&
    options.ribbonWidthScale > 0
      ? options.ribbonWidthScale
      : 1.1;
  const forwardOffset =
    typeof options?.cliffForwardOffset === 'number' &&
    Number.isFinite(options.cliffForwardOffset) &&
    options.cliffForwardOffset > 0
      ? Math.min(options.cliffForwardOffset, 1.5) * cellSize
      : 0;
  const verticalOverlap =
    typeof options?.verticalOverlap === 'number' &&
    Number.isFinite(options.verticalOverlap) &&
    options.verticalOverlap > 0
      ? Math.min(options.verticalOverlap, 2.0)
      : 0;

  let writtenCount = 0;

  for (let i = 0; i < iterCount; i += 1) {
    const index = useSpoutCap ? _selectedSpoutIndices[i] : i;
    const crownX = flow.waterfallCrownX[index];
    const crownZ = flow.waterfallCrownZ[index];
    const lowerX = flow.waterfallLowerCellX[index];
    const lowerZ = flow.waterfallLowerCellZ[index];
    if (
      crownX < 0 || crownZ < 0 || lowerX < 0 || lowerZ < 0 ||
      crownX >= width || lowerX >= width || crownZ >= height || lowerZ >= height
    ) continue;

    const crownIndex = crownZ * width + crownX;
    const lowerIndex = lowerZ * width + lowerX;
    const crownHeight = grid.heights[crownIndex];
    const lowerHeight = grid.heights[lowerIndex];
    if (!Number.isFinite(crownHeight) || !Number.isFinite(lowerHeight)) continue;
    const dropHeight = crownHeight - lowerHeight;
    if (dropHeight <= MIN_WATERFALL_DROP) continue;

    const deltaX = lowerX - crownX;
    const deltaZ = lowerZ - crownZ;
    const yaw = Math.atan2(deltaX, deltaZ);
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    const worldX = lowerX * cellSize - halfSpanX + sine * forwardOffset;
    const worldZ = lowerZ * cellSize - halfSpanZ + cosine * forwardOffset;
    const centerY = (crownHeight + lowerHeight) * 0.5;
    const ribbonHeight = dropHeight + verticalOverlap;
    const ribbonWidth = cellSize * widthScale;
    const matrixOffset = writtenCount * MATRIX_ELEMENT_COUNT;

    matrices[matrixOffset] = cosine * ribbonWidth;
    matrices[matrixOffset + 1] = 0;
    matrices[matrixOffset + 2] = -sine * ribbonWidth;
    matrices[matrixOffset + 3] = 0;
    matrices[matrixOffset + 4] = 0;
    matrices[matrixOffset + 5] = ribbonHeight;
    matrices[matrixOffset + 6] = 0;
    matrices[matrixOffset + 7] = 0;
    matrices[matrixOffset + 8] = sine;
    matrices[matrixOffset + 9] = 0;
    matrices[matrixOffset + 10] = cosine;
    matrices[matrixOffset + 11] = 0;
    matrices[matrixOffset + 12] = worldX;
    matrices[matrixOffset + 13] = centerY;
    matrices[matrixOffset + 14] = worldZ;
    matrices[matrixOffset + 15] = 1;
    writtenCount += 1;
  }

  return writtenCount;
}