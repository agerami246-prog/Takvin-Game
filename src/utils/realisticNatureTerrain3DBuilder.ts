import * as THREE from 'three';
import {
  getPaintedCobblestoneTexture,
  getPaintedFarmlandTexture,
  getPaintedMeadowTexture,
} from './paintedTerrainTextures';
import {
  computeRealisticNatureLayout,
  isOnSettlementRoadCorridor,
  sampleTerrainElevation,
  type NaturalTreePlacement,
  type RealisticNatureLayout,
} from './realisticNatureTerrainEngine';

export const REALISTIC_NATURE_TERRAIN_ROOT_NAME = 'realistic_nature_terrain_root';

// Module-scope scratch objects for strictly zero per-frame allocations inside updateRealisticNatureTerrainGroup
const _scratchObj = new THREE.Object3D();
const _scratchColor = new THREE.Color();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _colorC = new THREE.Color();

interface CanopyLayerTransforms {
  basePos: Float32Array;
  baseRot: Float32Array;
  baseScale: Float32Array;
}

interface CanopySwayData {
  count: number;
  swayPhases: Float32Array;
  lower: CanopyLayerTransforms;
  mid: CanopyLayerTransforms;
  top: CanopyLayerTransforms;
  grassCount: number;
  grassPos: Float32Array;
  grassRotY: Float32Array;
  grassScale: Float32Array;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function createSeededPrng(seed: number): () => number {
  let state = ((Math.trunc(seed) || 42) ^ 0x9e3779b9) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ProceduralTerrainMaps {
  albedoMap: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
  plazaMap: THREE.CanvasTexture | null;
  plazaBumpMap: THREE.CanvasTexture | null;
  roadMap: THREE.CanvasTexture | null;
  roadBumpMap: THREE.CanvasTexture | null;
  farmlandMap: THREE.CanvasTexture | null;
}

function safeGetPaintedTexture(getter: () => THREE.CanvasTexture): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    return getter();
  } catch {
    return null;
  }
}

function createProceduralTerrainTextures(seed: number): ProceduralTerrainMaps {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return {
      albedoMap: null,
      bumpMap: null,
      plazaMap: null,
      plazaBumpMap: null,
      roadMap: null,
      roadBumpMap: null,
      farmlandMap: null,
    };
  }

  const paintedMeadow = safeGetPaintedTexture(getPaintedMeadowTexture);
  if (paintedMeadow) {
    paintedMeadow.repeat.set(14, 14);
  }
  const paintedCobble = safeGetPaintedTexture(getPaintedCobblestoneTexture);
  if (paintedCobble) {
    paintedCobble.repeat.set(4, 4);
  }
  const paintedFarmland = safeGetPaintedTexture(getPaintedFarmlandTexture);
  if (paintedFarmland) {
    paintedFarmland.repeat.set(2, 2);
  }

  const rand = createSeededPrng(seed + 713);
  const size = 256;

  // Micro-relief Bump Map (soil & turf grain)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Matching Mortar Bump Map for cobblestone plaza & terrace
  const plazaBumpCanvas = document.createElement('canvas');
  plazaBumpCanvas.width = size;
  plazaBumpCanvas.height = size;
  const pbCtx = plazaBumpCanvas.getContext('2d');

  // Matching Mortar Bump Map for cobblestone streets
  const roadSize = 128;
  const roadBumpCanvas = document.createElement('canvas');
  roadBumpCanvas.width = roadSize;
  roadBumpCanvas.height = roadSize;
  const rbCtx = roadBumpCanvas.getContext('2d');

  if (!bCtx || !pbCtx || !rbCtx) {
    return {
      albedoMap: paintedMeadow,
      bumpMap: null,
      plazaMap: paintedCobble,
      plazaBumpMap: null,
      roadMap: paintedCobble,
      roadBumpMap: null,
      farmlandMap: paintedFarmland,
    };
  }

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.8;
    const bumpVal = Math.floor(96 + rand() * 68);
    bCtx.fillStyle = `rgba(${bumpVal}, ${bumpVal}, ${bumpVal}, 0.35)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();
  }

  bCtx.lineWidth = 1;
  for (let i = 0; i < 650; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 6;
    const tilt = (rand() - 0.5) * 3;
    const bLight = Math.floor(145 + rand() * 55);
    bCtx.strokeStyle = `rgba(${bLight}, ${bLight}, ${bLight}, 0.32)`;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + tilt, y - len);
    bCtx.stroke();
  }

  pbCtx.fillStyle = '#3e3e3e';
  pbCtx.fillRect(0, 0, size, size);
  const cell = 32;
  for (let row = 0; row < size / cell; row += 1) {
    for (let col = 0; col < size / cell; col += 1) {
      const offsetX = row % 2 === 0 ? 0 : cell * 0.5;
      const sx = (col * cell + offsetX) % size;
      const sy = row * cell;
      const bumpStone = Math.floor(178 + rand() * 38);
      pbCtx.fillStyle = `rgb(${bumpStone}, ${bumpStone}, ${bumpStone})`;
      pbCtx.fillRect(sx + 2.5, sy + 2.5, cell - 5, cell - 5);
    }
  }

  rbCtx.fillStyle = '#3c3c3c';
  rbCtx.fillRect(0, 0, roadSize, roadSize);
  const curbPx = 12;
  rbCtx.fillStyle = '#d4d4d4';
  rbCtx.fillRect(1, 0, curbPx - 2, roadSize);
  rbCtx.fillRect(roadSize - curbPx + 1, 0, curbPx - 2, roadSize);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(14, 14);
  bumpMap.needsUpdate = true;

  const plazaBumpMap = new THREE.CanvasTexture(plazaBumpCanvas);
  plazaBumpMap.wrapS = THREE.RepeatWrapping;
  plazaBumpMap.wrapT = THREE.RepeatWrapping;
  plazaBumpMap.repeat.set(4, 4);
  plazaBumpMap.needsUpdate = true;

  const roadBumpMap = new THREE.CanvasTexture(roadBumpCanvas);
  roadBumpMap.wrapS = THREE.ClampToEdgeWrapping;
  roadBumpMap.wrapT = THREE.RepeatWrapping;
  roadBumpMap.repeat.set(1, 1);
  roadBumpMap.needsUpdate = true;

  return {
    albedoMap: paintedMeadow,
    bumpMap,
    plazaMap: paintedCobble,
    plazaBumpMap,
    roadMap: paintedCobble,
    roadBumpMap,
    farmlandMap: paintedFarmland,
  };
}

function buildTerrainMesh(
  settlementRadius: number,
  worldRadius: number,
  seed: number,
  albedoMap: THREE.CanvasTexture | null,
  bumpMap: THREE.CanvasTexture | null,
): THREE.Mesh {
  const span = worldRadius * 2.15;
  const segments = 76;
  const geo = new THREE.PlaneGeometry(span, span, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const vertexCount = posAttr.count;
  const colors = new Float32Array(vertexCount * 3);

  // Warm sunlit painterly vertex tints designed to multiply cleanly with getPaintedMeadowTexture()
  const basinEarth = _colorA.set('#d8ceb8');
  const meadowGreen = _colorB.set('#d4e3b8');
  const forestGreen = new THREE.Color('#a8c293');
  const mossHighland = new THREE.Color('#bfc99b');
  const rockRidge = new THREE.Color('#c7c0b2');
  const roadEarth = new THREE.Color('#dfd3bc');

  for (let i = 0; i < vertexCount; i += 1) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = sampleTerrainElevation(x, z, settlementRadius, seed);
    posAttr.setY(i, y);

    const r = Math.hypot(x, z);
    const basinRatio = clampFinite(r / Math.max(1, settlementRadius), 0, 1.5, 0);

    if (r <= settlementRadius * 1.03) {
      // Smooth blend from warm sunlit center soil to layered olive-gold meadow rim
      const grassMix = clampFinite((basinRatio - 0.28) / 0.72, 0, 1, 0);
      _colorC.copy(basinEarth).lerp(meadowGreen, grassMix);
    } else if (y < 2.8) {
      const forestMix = clampFinite(y / 2.8, 0, 1, 0);
      _colorC.copy(meadowGreen).lerp(forestGreen, forestMix);
    } else {
      const highMix = clampFinite((y - 2.8) / 4.2, 0, 1, 0);
      _colorC.copy(forestGreen).lerp(mossHighland, Math.min(1, highMix * 1.3));
      if (y > 5.0) {
        const rockMix = clampFinite((y - 5.0) / 3.8, 0, 1, 0);
        _colorC.lerp(rockRidge, rockMix);
      }
    }

    // Subtle packed-earth tint along cardinal road exits
    if (r <= settlementRadius * 1.85 && isOnSettlementRoadCorridor(x, z, settlementRadius)) {
      const roadFade = 1 - clampFinite((r - settlementRadius * 0.85) / settlementRadius, 0, 1, 0);
      _colorC.lerp(roadEarth, roadFade * 0.55);
    }

    // Subtle deterministic tonal micro-variation
    const micro = (Math.sin(x * 0.43 + z * 0.37) * 0.5 + 0.5) * 0.06 - 0.03;
    colors[i * 3] = clampFinite(_colorC.r + micro, 0.05, 0.98, 0.75);
    colors[i * 3 + 1] = clampFinite(_colorC.g + micro, 0.05, 0.98, 0.82);
    colors[i * 3 + 2] = clampFinite(_colorC.b + micro * 0.7, 0.05, 0.98, 0.65);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const meadowTexture = albedoMap ?? safeGetPaintedTexture(getPaintedMeadowTexture);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: meadowTexture,
    bumpMap: bumpMap,
    bumpScale: 0.14,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.94,
    metalness: 0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'natural_terrain_mesh';
  mesh.receiveShadow = true;
  return mesh;
}

interface SettlementPlotPadSpec {
  /** Normalized X coordinate relative to settlementRadius */
  readonly nx: number;
  /** Normalized Z coordinate relative to settlementRadius */
  readonly nz: number;
  /** Normalized pad width relative to settlementRadius */
  readonly nw: number;
  /** Normalized pad depth relative to settlementRadius */
  readonly nd: number;
  /** Pad orientation aligned to nearest road or central plaza */
  readonly rotY: number;
}

/**
 * Planned civic, craft, and inner-quadrant residential plot footprints
 * (strictly clear of the 4 cardinal road corridors and central plaza).
 */
const SETTLEMENT_FOUNDATION_PAD_SPECS: readonly SettlementPlotPadSpec[] = [
  // Civic & craft districts: Market (S), Blacksmith (W), Academy (E), Barracks (N)
  { nx: 0.237, nz: 0.416, nw: 0.215, nd: 0.195, rotY: -Math.PI * 0.5 },
  { nx: -0.237, nz: 0.416, nw: 0.215, nd: 0.195, rotY: Math.PI * 0.5 },
  { nx: -0.426, nz: -0.226, nw: 0.205, nd: 0.19, rotY: 0 },
  { nx: 0.426, nz: -0.226, nw: 0.218, nd: 0.198, rotY: 0 },
  { nx: -0.237, nz: -0.437, nw: 0.212, nd: 0.195, rotY: Math.PI * 0.5 },
  { nx: 0.237, nz: -0.437, nw: 0.212, nd: 0.195, rotY: -Math.PI * 0.5 },
  // Spaced inner-quadrant residential plots
  { nx: 0.447, nz: 0.216, nw: 0.156, nd: 0.148, rotY: Math.PI },
  { nx: -0.447, nz: 0.216, nw: 0.156, nd: 0.148, rotY: Math.PI },
  { nx: 0.479, nz: -0.479, nw: 0.156, nd: 0.148, rotY: -Math.PI * 0.25 },
  { nx: -0.479, nz: -0.479, nw: 0.156, nd: 0.148, rotY: Math.PI * 0.25 },
  { nx: 0.468, nz: 0.468, nw: 0.156, nd: 0.148, rotY: -Math.PI * 0.75 },
  { nx: -0.468, nz: 0.468, nw: 0.156, nd: 0.148, rotY: Math.PI * 0.75 },
  { nx: -0.679, nz: -0.216, nw: 0.156, nd: 0.148, rotY: 0 },
  { nx: 0.679, nz: -0.216, nw: 0.156, nd: 0.148, rotY: 0 },
];

/**
 * Outer agricultural farmland plot strips nestled in the outer settlement quadrants.
 */
const OUTER_FARMLAND_PLOT_SPECS: readonly SettlementPlotPadSpec[] = [
  { nx: 0.68, nz: 0.24, nw: 0.165, nd: 0.155, rotY: 0.12 },
  { nx: -0.68, nz: 0.24, nw: 0.165, nd: 0.155, rotY: -0.12 },
  { nx: 0.25, nz: 0.68, nw: 0.16, nd: 0.15, rotY: Math.PI * 0.5 },
  { nx: -0.25, nz: 0.68, nw: 0.16, nd: 0.15, rotY: -Math.PI * 0.5 },
];

/**
 * Builds a lightweight, terrain-conforming cobblestone avenue ribbon with grounded roadside curb skirts.
 * Cross-section spans -right..+right (dir x right = +Y) so all faces have outward CCW normals.
 */
function createTerrainConformingAvenueGeometry(
  dirX: number,
  dirZ: number,
  innerR: number,
  outerR: number,
  width: number,
  topOffset: number,
  skirtDepth: number,
  lengthSegments: number,
  settlementRadius: number,
  seed: number,
  tileWorldLen: number,
): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const skirtOutW = halfW + 0.045;
  const rightX = dirZ;
  const rightZ = -dirX;
  const spanLen = Math.max(0.5, outerR - innerR);
  const safeTileLen = Math.max(0.5, tileWorldLen);

  const stations = lengthSegments + 1;
  const positions = new Float32Array(stations * 4 * 3);
  const uvs = new Float32Array(stations * 4 * 2);
  const indices: number[] = [];

  const baseCenterY = sampleTerrainElevation(0, 0, settlementRadius, seed);

  for (let k = 0; k < stations; k += 1) {
    const t = k / lengthSegments;
    const r = innerR + spanLen * t;
    const cx = dirX * r;
    const cz = dirZ * r;

    const lx = cx - rightX * halfW;
    const lz = cz - rightZ * halfW;
    const rx = cx + rightX * halfW;
    const rz = cz + rightZ * halfW;

    const yC = sampleTerrainElevation(cx, cz, settlementRadius, seed);
    const yL = sampleTerrainElevation(lx, lz, settlementRadius, seed);
    const yR = sampleTerrainElevation(rx, rz, settlementRadius, seed);
    const terrainTop = Math.max(yC, yL, yR);
    // Blend seamlessly to plaza level at the inner threshold
    const plazaBlend = k === 0 ? 1 : k === 1 ? 0.35 : 0;
    const surfaceY = terrainTop * (1 - plazaBlend) + baseCenterY * plazaBlend + topOffset;
    const skirtY = Math.min(yC, yL, yR) - skirtDepth;

    const vCoord = (spanLen * t) / safeTileLen;
    const baseV = k * 4;

    // 0: left curb skirt bottom
    positions[baseV * 3] = cx - rightX * skirtOutW;
    positions[baseV * 3 + 1] = skirtY;
    positions[baseV * 3 + 2] = cz - rightZ * skirtOutW;
    uvs[baseV * 2] = 0;
    uvs[baseV * 2 + 1] = vCoord;

    // 1: left curb top edge
    positions[(baseV + 1) * 3] = lx;
    positions[(baseV + 1) * 3 + 1] = surfaceY;
    positions[(baseV + 1) * 3 + 2] = lz;
    uvs[(baseV + 1) * 2] = 0;
    uvs[(baseV + 1) * 2 + 1] = vCoord;

    // 2: right curb top edge
    positions[(baseV + 2) * 3] = rx;
    positions[(baseV + 2) * 3 + 1] = surfaceY;
    positions[(baseV + 2) * 3 + 2] = rz;
    uvs[(baseV + 2) * 2] = 1;
    uvs[(baseV + 2) * 2 + 1] = vCoord;

    // 3: right curb skirt bottom
    positions[(baseV + 3) * 3] = cx + rightX * skirtOutW;
    positions[(baseV + 3) * 3 + 1] = skirtY;
    positions[(baseV + 3) * 3 + 2] = cz + rightZ * skirtOutW;
    uvs[(baseV + 3) * 2] = 1;
    uvs[(baseV + 3) * 2 + 1] = vCoord;

    if (k < lengthSegments) {
      const a = baseV;
      const b = baseV + 4;
      for (let j = 0; j < 3; j += 1) {
        indices.push(a + j, b + j, b + j + 1);
        indices.push(a + j, b + j + 1, a + j + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a lightweight, terrain-conforming circular cobblestone ring street with polar arc-length UVs
 * so cobble courses and dressed-stone curbs follow the district ring smoothly at 1:1 avenue scale.
 */
function createTerrainConformingRingStreetGeometry(
  innerR: number,
  outerR: number,
  topOffset: number,
  skirtDepth: number,
  radialSegments: number,
  settlementRadius: number,
  seed: number,
  tileWorldLen: number,
): THREE.BufferGeometry {
  const midR = (innerR + outerR) * 0.5;
  const circumference = Math.PI * 2 * midR;
  const ringVRepeats = Math.max(6, Math.round(circumference / Math.max(0.5, tileWorldLen)));
  const innerSkirtR = Math.max(0.2, innerR - 0.04);
  const outerSkirtR = outerR + 0.04;

  const stations = radialSegments + 1;
  const positions = new Float32Array(stations * 4 * 3);
  const uvs = new Float32Array(stations * 4 * 2);
  const indices: number[] = [];

  for (let k = 0; k < stations; k += 1) {
    const t = k / radialSegments;
    const theta = t * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const ix = cosT * innerR;
    const iz = sinT * innerR;
    const mx = cosT * midR;
    const mz = sinT * midR;
    const ox = cosT * outerR;
    const oz = sinT * outerR;

    const yIn = sampleTerrainElevation(ix, iz, settlementRadius, seed);
    const yMid = sampleTerrainElevation(mx, mz, settlementRadius, seed);
    const yOut = sampleTerrainElevation(ox, oz, settlementRadius, seed);
    const surfaceY = Math.max(yIn, yMid, yOut) + topOffset;
    const skirtY = Math.min(yIn, yMid, yOut) - skirtDepth;

    const vCoord = t * ringVRepeats;
    const baseV = k * 4;

    // 0: inner curb skirt bottom
    positions[baseV * 3] = cosT * innerSkirtR;
    positions[baseV * 3 + 1] = skirtY;
    positions[baseV * 3 + 2] = sinT * innerSkirtR;
    uvs[baseV * 2] = 0;
    uvs[baseV * 2 + 1] = vCoord;

    // 1: inner top curb edge
    positions[(baseV + 1) * 3] = ix;
    positions[(baseV + 1) * 3 + 1] = surfaceY;
    positions[(baseV + 1) * 3 + 2] = iz;
    uvs[(baseV + 1) * 2] = 0;
    uvs[(baseV + 1) * 2 + 1] = vCoord;

    // 2: outer top curb edge
    positions[(baseV + 2) * 3] = ox;
    positions[(baseV + 2) * 3 + 1] = surfaceY;
    positions[(baseV + 2) * 3 + 2] = oz;
    uvs[(baseV + 2) * 2] = 1;
    uvs[(baseV + 2) * 2 + 1] = vCoord;

    // 3: outer curb skirt bottom
    positions[(baseV + 3) * 3] = cosT * outerSkirtR;
    positions[(baseV + 3) * 3 + 1] = skirtY;
    positions[(baseV + 3) * 3 + 2] = sinT * outerSkirtR;
    uvs[(baseV + 3) * 2] = 1;
    uvs[(baseV + 3) * 2 + 1] = vCoord;

    if (k < radialSegments) {
      const a = baseV;
      const b = baseV + 4;
      for (let j = 0; j < 3; j += 1) {
        indices.push(a + j, b + j, b + j + 1);
        indices.push(a + j, b + j + 1, a + j + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds 4 curved dressed-stone plaza curb arcs in the NE, NW, SE, SW quadrants so the 4 cardinal
 * radial avenues join the circular cobblestone central plaza through clean open thresholds.
 */
function createPlazaCurbArcsGeometry(
  innerR: number,
  outerR: number,
  topY: number,
  innerBaseY: number,
  outerBaseY: number,
  avenueHalfAngle: number,
  segmentsPerQuad: number,
): THREE.BufferGeometry {
  const quadCenters = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  const halfSpan = Math.max(0.08, Math.PI * 0.25 - avenueHalfAngle);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let vertexCursor = 0;
  for (let q = 0; q < quadCenters.length; q += 1) {
    const startAngle = quadCenters[q] - halfSpan;
    const endAngle = quadCenters[q] + halfSpan;
    const quadBase = vertexCursor;

    for (let k = 0; k <= segmentsPerQuad; k += 1) {
      const t = k / segmentsPerQuad;
      const theta = startAngle + (endAngle - startAngle) * t;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // 0: inner foot, 1: inner top, 2: outer top, 3: outer foot
      positions.push(
        cosT * innerR, innerBaseY, sinT * innerR,
        cosT * innerR, topY, sinT * innerR,
        cosT * outerR, topY, sinT * outerR,
        cosT * (outerR + 0.03), outerBaseY, sinT * (outerR + 0.03),
      );
      uvs.push(
        0, t * 2,
        0.2, t * 2,
        0.8, t * 2,
        1, t * 2,
      );

      if (k < segmentsPerQuad) {
        const a = quadBase + k * 4;
        const b = a + 4;
        for (let j = 0; j < 3; j += 1) {
          indices.push(a + j, b + j, b + j + 1);
          indices.push(a + j, b + j + 1, a + j + 1);
        }
      }
      vertexCursor += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a lightweight battered/beveled matte stone foundation plinth (unit 1x1x1 centered at origin)
 * with world-proportioned top stone UVs and crisp creased side normals for InstancedMesh plot pads.
 */
function createBeveledFoundationPadGeometry(): THREE.BufferGeometry {
  const tx = 0.465;
  const tz = 0.465;
  const bx = 0.5;
  const bz = 0.5;
  const topY = 0.5;
  const botY = -0.5;

  // Non-shared per-face vertices (5 faces: top + 4 sloped masonry flanks; bottom sits underground)
  const positions = new Float32Array([
    // Top face (+Y)
    -tx, topY, -tz,
    -tx, topY, tz,
    tx, topY, tz,
    tx, topY, -tz,
    // South flank (+Z)
    -tx, topY, tz,
    -bx, botY, bz,
    bx, botY, bz,
    tx, topY, tz,
    // North flank (-Z)
    tx, topY, -tz,
    bx, botY, -bz,
    -bx, botY, -bz,
    -tx, topY, -tz,
    // East flank (+X)
    tx, topY, tz,
    bx, botY, bz,
    bx, botY, -bz,
    tx, topY, -tz,
    // West flank (-X)
    -tx, topY, -tz,
    -bx, botY, -bz,
    -bx, botY, bz,
    -tx, topY, tz,
  ]);

  // Scale top UVs to [0.08..0.42] so 4x4 repeating plazaMap matches courtyard stone scale
  const uvs = new Float32Array([
    // Top face
    0.08, 0.08,
    0.08, 0.42,
    0.42, 0.42,
    0.42, 0.08,
    // South flank
    0.08, 0.14,
    0.08, 0.02,
    0.42, 0.02,
    0.42, 0.14,
    // North flank
    0.08, 0.14,
    0.08, 0.02,
    0.42, 0.02,
    0.42, 0.14,
    // East flank
    0.08, 0.14,
    0.08, 0.02,
    0.42, 0.02,
    0.42, 0.14,
    // West flank
    0.08, 0.14,
    0.08, 0.02,
    0.42, 0.02,
    0.42, 0.14,
  ]);

  const indices = [
    0, 1, 2, 0, 2, 3,
    4, 5, 6, 4, 6, 7,
    8, 9, 10, 8, 10, 11,
    12, 13, 14, 12, 14, 15,
    16, 17, 18, 16, 18, 19,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildSettlementPlazaGroup(
  settlementRadius: number,
  seed: number,
  plazaMap: THREE.CanvasTexture | null,
  plazaBumpMap: THREE.CanvasTexture | null,
  roadMap: THREE.CanvasTexture | null,
  roadBumpMap: THREE.CanvasTexture | null,
  farmlandMap: THREE.CanvasTexture | null,
): THREE.Group {
  const plazaGroup = new THREE.Group();
  plazaGroup.name = 'natural_settlement_plaza';

  const baseCenterY = sampleTerrainElevation(0, 0, settlementRadius, seed);
  const cobblestoneTexture = plazaMap ?? roadMap ?? safeGetPaintedTexture(getPaintedCobblestoneTexture);
  const farmlandTexture = farmlandMap ?? safeGetPaintedTexture(getPaintedFarmlandTexture);

  // Hand-painted matte warm-stone central plaza material (roughness 0.92, zero emissive)
  const cobblePlazaMat = new THREE.MeshStandardMaterial({
    color: '#e6d8c0',
    map: cobblestoneTexture,
    bumpMap: plazaBumpMap,
    bumpScale: 0.045,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Hand-painted matte warm-stone material for the 4 radial cobblestone avenues
  const cobbleAvenueMat = new THREE.MeshStandardMaterial({
    color: '#e6d8c0',
    map: cobblestoneTexture,
    bumpMap: roadBumpMap ?? plazaBumpMap,
    bumpScale: 0.048,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Hand-painted matte warm-stone material for the cobblestone district ring street
  const cobbleRingMat = new THREE.MeshStandardMaterial({
    color: '#d8c7ab',
    map: cobblestoneTexture,
    bumpMap: roadBumpMap ?? plazaBumpMap,
    bumpScale: 0.048,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Hand-painted matte warm stone for upper citadel terrace & top stair landings (roughness 0.92, zero emissive)
  const terraceStoneMat = new THREE.MeshStandardMaterial({
    color: '#e8dac4',
    map: cobblestoneTexture,
    bumpMap: plazaBumpMap,
    bumpScale: 0.034,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Contrasting warm stone for lower terrace plinth, stair risers, cheek-walls & plaza curbs
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: '#d4c3a7',
    map: cobblestoneTexture,
    bumpMap: plazaBumpMap,
    bumpScale: 0.03,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // 1. Raised Circular Cobblestone Central Plaza (clearly above grass at y + 0.126, grounded below terrain)
  const plazaRadius = settlementRadius * 0.33;
  const plazaThickness = 0.18;
  const plazaTopY = baseCenterY + 0.126;
  const centerDiscGeo = new THREE.CylinderGeometry(plazaRadius, plazaRadius * 1.035, plazaThickness, 36);
  const centerDisc = new THREE.Mesh(centerDiscGeo, cobblePlazaMat);
  centerDisc.name = 'central_cobblestone_plaza';
  centerDisc.position.y = plazaTopY - plazaThickness * 0.5;
  centerDisc.receiveShadow = true;
  plazaGroup.add(centerDisc);

  // Four curved dressed-stone curb arcs framing the central plaza between the 4 radial avenues
  const avenueWidth = Math.max(1.55, settlementRadius * 0.175);
  const avenueHalfAngle = Math.asin(Math.min(0.42, (avenueWidth * 0.54) / Math.max(0.5, plazaRadius)));
  const curbGeo = createPlazaCurbArcsGeometry(
    plazaRadius * 0.96,
    plazaRadius * 1.035,
    plazaTopY + 0.022,
    plazaTopY - 0.008,
    baseCenterY - 0.05,
    avenueHalfAngle,
    8,
  );
  const curbRing = new THREE.Mesh(curbGeo, trimStoneMat);
  curbRing.name = 'central_plaza_curb_ring';
  curbRing.castShadow = true;
  curbRing.receiveShadow = true;
  plazaGroup.add(curbRing);

  // 2. Stepped Warm-Stone Citadel Terrace Plinth with Front (+Z) Stairs beneath Central Town Hall
  const terraceGroup = new THREE.Group();
  terraceGroup.name = 'citadel_terrace_group';

  const lowerTerraceR = settlementRadius * 0.24;
  const lowerTerraceH = 0.064;
  const lowerTopY = plazaTopY + 0.056;
  const lowerTerraceGeo = new THREE.CylinderGeometry(
    lowerTerraceR * 0.985,
    lowerTerraceR * 1.025,
    lowerTerraceH,
    16,
  );
  const lowerTerrace = new THREE.Mesh(lowerTerraceGeo, trimStoneMat);
  lowerTerrace.name = 'citadel_terrace_lower';
  lowerTerrace.position.y = lowerTopY - lowerTerraceH * 0.5;
  lowerTerrace.castShadow = true;
  lowerTerrace.receiveShadow = true;
  terraceGroup.add(lowerTerrace);

  const upperTerraceR = settlementRadius * 0.192;
  const upperTerraceH = 0.068;
  const upperTopY = lowerTopY + 0.062;
  const upperTerraceGeo = new THREE.CylinderGeometry(
    upperTerraceR * 0.99,
    upperTerraceR * 1.02,
    upperTerraceH,
    16,
  );
  const upperTerrace = new THREE.Mesh(upperTerraceGeo, terraceStoneMat);
  upperTerrace.name = 'citadel_terrace_upper';
  upperTerrace.position.y = upperTopY - upperTerraceH * 0.5;
  upperTerrace.castShadow = true;
  upperTerrace.receiveShadow = true;
  terraceGroup.add(upperTerrace);

  // Front stepped warm-stone stairs descending along +Z onto the central plaza & south avenue
  const stairsGroup = new THREE.Group();
  stairsGroup.name = 'citadel_terrace_stairs';
  const totalRise = upperTopY - plazaTopY;
  const stairWidth = settlementRadius * 0.136;
  const stepDepth = Math.max(0.22, settlementRadius * 0.028);
  // Non-coplanar riser ratios so no stair tread ever Z-fights with upper or lower terrace tops
  const stepHeightRatios: readonly number[] = [0.78, 0.56, 0.28];
  const stepCount = stepHeightRatios.length;
  const stairStartZ = upperTerraceR * 0.96;

  for (let s = 0; s < stepCount; s += 1) {
    const treadRise = totalRise * stepHeightRatios[s];
    const treadH = treadRise + 0.008;
    const treadW = stairWidth * (1 + s * 0.065);
    const treadGeo = new THREE.BoxGeometry(treadW, treadH, stepDepth + 0.015);
    const tread = new THREE.Mesh(treadGeo, s === 0 ? terraceStoneMat : trimStoneMat);
    tread.name = `citadel_stair_step_${s}`;
    tread.position.set(
      0,
      plazaTopY + treadRise - treadH * 0.5,
      stairStartZ + stepDepth * (s + 0.5),
    );
    tread.castShadow = true;
    tread.receiveShadow = true;
    stairsGroup.add(tread);
  }

  // Low flanking stone cheek-walls and front pier blocks framing the grand Town Hall stairs
  const cheekLen = stepDepth * stepCount + 0.1;
  const cheekH = totalRise * 1.08;
  const cheekW = Math.max(0.12, settlementRadius * 0.015);
  const cheekGeo = new THREE.BoxGeometry(cheekW, cheekH, cheekLen);
  const pierGeo = new THREE.BoxGeometry(cheekW * 1.45, cheekH * 1.12, cheekW * 1.45);
  const cheekZ = stairStartZ + cheekLen * 0.48;
  const pierZ = stairStartZ + cheekLen + cheekW * 0.35;
  for (const side of [-1, 1] as const) {
    const sideX = side * (stairWidth * 0.56 + cheekW * 0.5);
    const cheek = new THREE.Mesh(cheekGeo, trimStoneMat);
    cheek.name = side < 0 ? 'citadel_stair_cheek_left' : 'citadel_stair_cheek_right';
    cheek.position.set(sideX, plazaTopY + cheekH * 0.5 - 0.004, cheekZ);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    stairsGroup.add(cheek);

    const pier = new THREE.Mesh(pierGeo, terraceStoneMat);
    pier.name = side < 0 ? 'citadel_stair_pier_left' : 'citadel_stair_pier_right';
    pier.position.set(sideX, plazaTopY + cheekH * 0.56 - 0.004, pierZ);
    pier.castShadow = true;
    pier.receiveShadow = true;
    stairsGroup.add(pier);
  }

  terraceGroup.add(stairsGroup);
  plazaGroup.add(terraceGroup);

  // 3. Four High-Contrast Matte Warm-Stone Radial Avenues (Central Plaza -> 4 Outer Wall Gates N/S/E/W)
  const avenueInnerR = plazaRadius * 0.985;
  const avenueOuterR = settlementRadius * 1.05;
  const roadTileWorldLen = Math.max(1.6, avenueWidth * 0.92);
  const cardinalAvenues: ReadonlyArray<{ name: string; dirX: number; dirZ: number }> = [
    { name: 'cobblestone_avenue_north', dirX: 0, dirZ: -1 },
    { name: 'cobblestone_avenue_south', dirX: 0, dirZ: 1 },
    { name: 'cobblestone_avenue_east', dirX: 1, dirZ: 0 },
    { name: 'cobblestone_avenue_west', dirX: -1, dirZ: 0 },
  ];

  for (let i = 0; i < cardinalAvenues.length; i += 1) {
    const av = cardinalAvenues[i];
    const roadGeo = createTerrainConformingAvenueGeometry(
      av.dirX,
      av.dirZ,
      avenueInnerR,
      avenueOuterR,
      avenueWidth,
      0.123,
      0.08,
      14,
      settlementRadius,
      seed,
      roadTileWorldLen,
    );
    const roadMesh = new THREE.Mesh(roadGeo, cobbleAvenueMat);
    roadMesh.name = av.name;
    roadMesh.receiveShadow = true;
    plazaGroup.add(roadMesh);
  }

  // 4. High-Contrast Cobblestone Ring Street Connecting the Districts (clear of plaza & perimeter wall)
  const ringInnerR = settlementRadius * 0.56;
  const ringOuterR = settlementRadius * 0.64;
  const ringStreetGeo = createTerrainConformingRingStreetGeometry(
    ringInnerR,
    ringOuterR,
    0.12,
    0.08,
    48,
    settlementRadius,
    seed,
    roadTileWorldLen,
  );
  const ringStreet = new THREE.Mesh(ringStreetGeo, cobbleRingMat);
  ringStreet.name = 'cobblestone_district_ring_street';
  ringStreet.receiveShadow = true;
  plazaGroup.add(ringStreet);

  // 5. Subtle Matte Stone Foundation Pads under Settlement Plots (single InstancedMesh draw call)
  const padCount = SETTLEMENT_FOUNDATION_PAD_SPECS.length;
  const padGeo = createBeveledFoundationPadGeometry();
  const padMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: cobblestoneTexture,
    bumpMap: plazaBumpMap,
    bumpScale: 0.03,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const padsMesh = new THREE.InstancedMesh(padGeo, padMat, padCount);
  padsMesh.name = 'settlement_plot_foundation_pads_instanced';
  padsMesh.receiveShadow = true;
  padsMesh.castShadow = false;

  const padHeight = 0.14;
  for (let i = 0; i < padCount; i += 1) {
    const spec = SETTLEMENT_FOUNDATION_PAD_SPECS[i];
    const px = spec.nx * settlementRadius;
    const pz = spec.nz * settlementRadius;
    const groundY = sampleTerrainElevation(px, pz, settlementRadius, seed);
    const pw = spec.nw * settlementRadius;
    const pd = spec.nd * settlementRadius;

    // Anchor plinth base deep into terrain so buildings rest firmly grounded even on outer slopes
    _scratchObj.position.set(px, groundY + padHeight * 0.5 - 0.094, pz);
    _scratchObj.rotation.set(0, spec.rotY, 0);
    _scratchObj.scale.set(pw, padHeight, pd);
    _scratchObj.updateMatrix();
    padsMesh.setMatrixAt(i, _scratchObj.matrix);

    // Warm-stone tonal variation per plot (civic/craft plots slightly lighter limestone)
    const tint = i < 6 ? '#e2d3ba' : '#d2c0a3';
    _scratchColor.set(tint).offsetHSL(0, 0, ((i % 3) - 1) * 0.015);
    padsMesh.setColorAt(i, _scratchColor);
  }
  padsMesh.instanceMatrix.needsUpdate = true;
  if (padsMesh.instanceColor) padsMesh.instanceColor.needsUpdate = true;
  padsMesh.computeBoundingSphere();
  plazaGroup.add(padsMesh);

  // 6. Outer Agricultural Farmland Plots with Tilled Soil & Crop Rows (single InstancedMesh draw call)
  const farmPlotCount = OUTER_FARMLAND_PLOT_SPECS.length;
  const farmPlotGeo = createBeveledFoundationPadGeometry();
  const farmPlotMat = new THREE.MeshStandardMaterial({
    color: '#e8dcc8',
    map: farmlandTexture,
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const farmPlotsMesh = new THREE.InstancedMesh(farmPlotGeo, farmPlotMat, farmPlotCount);
  farmPlotsMesh.name = 'outer_farmland_plots_instanced';
  farmPlotsMesh.receiveShadow = true;
  farmPlotsMesh.castShadow = false;

  const farmPlotHeight = 0.11;
  for (let i = 0; i < farmPlotCount; i += 1) {
    const spec = OUTER_FARMLAND_PLOT_SPECS[i];
    const fx = spec.nx * settlementRadius;
    const fz = spec.nz * settlementRadius;
    const groundY = sampleTerrainElevation(fx, fz, settlementRadius, seed);
    const fw = spec.nw * settlementRadius;
    const fd = spec.nd * settlementRadius;

    _scratchObj.position.set(fx, groundY + farmPlotHeight * 0.5 - 0.072, fz);
    _scratchObj.rotation.set(0, spec.rotY, 0);
    _scratchObj.scale.set(fw, farmPlotHeight, fd);
    _scratchObj.updateMatrix();
    farmPlotsMesh.setMatrixAt(i, _scratchObj.matrix);

    _scratchColor.set('#ffffff').offsetHSL(0, 0, ((i % 2) - 0.5) * 0.02);
    farmPlotsMesh.setColorAt(i, _scratchColor);
  }
  farmPlotsMesh.instanceMatrix.needsUpdate = true;
  if (farmPlotsMesh.instanceColor) farmPlotsMesh.instanceColor.needsUpdate = true;
  farmPlotsMesh.computeBoundingSphere();
  plazaGroup.add(farmPlotsMesh);

  return plazaGroup;
}

function createSculptedFoliageGeometry(seed: number, radius: number, detail: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      Math.sin(vx * 3.7 + seed * 0.13) * 0.11 +
      Math.cos(vy * 4.3 - vz * 3.1) * 0.09;
    const factor = 1 + n;
    pos.setXYZ(i, vx * factor, vy * factor, vz * factor);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createSculptedBoulderGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.75, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      Math.sin(vx * 2.9 + vz * 3.3 + seed * 0.27) * 0.16 +
      Math.cos(vy * 3.7 - vx * 2.1) * 0.12;
    const flatBottom = vy < -0.2 ? 0.72 : 1.0;
    pos.setXYZ(i, vx * (1 + n), vy * flatBottom * (1 + n * 0.6), vz * (1 - n * 0.5));
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
  // 5 crossed tapered meadow grass blades pivoting cleanly at y = 0
  const bladeCount = 5;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let b = 0; b < bladeCount; b += 1) {
    const angle = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.25;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const baseWidth = 0.085;
    const height = 0.42 + (b % 3) * 0.11;
    const lean = 0.12 + (b % 2) * 0.07;

    const ox = cosA * 0.04;
    const oz = sinA * 0.04;
    const tx = -sinA * baseWidth;
    const tz = cosA * baseWidth;

    const baseIdx = b * 3;
    // Left base, right base, outward-leaning tip
    positions.push(
      ox - tx, 0, oz - tz,
      ox + tx, 0, oz + tz,
      ox + cosA * lean, height, oz + sinA * lean,
    );
    normals.push(
      cosA * 0.4, 0.9, sinA * 0.4,
      cosA * 0.4, 0.9, sinA * 0.4,
      cosA * 0.4, 0.9, sinA * 0.4,
    );
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function getTreeCanopyProfile(
  tree: NaturalTreePlacement,
  layer: 'lower' | 'mid' | 'top',
): { yOffset: number; xOffset: number; zOffset: number; sx: number; sy: number; sz: number } {
  const s = tree.scale;
  if (tree.species === 'pine') {
    if (layer === 'lower') {
      return { yOffset: 1.55 * s, xOffset: 0.04 * s, zOffset: -0.03 * s, sx: 1.15 * s, sy: 0.64 * s, sz: 1.15 * s };
    }
    if (layer === 'mid') {
      return { yOffset: 2.38 * s, xOffset: -0.03 * s, zOffset: 0.03 * s, sx: 0.85 * s, sy: 0.68 * s, sz: 0.85 * s };
    }
    return { yOffset: 3.18 * s, xOffset: 0, zOffset: 0, sx: 0.5 * s, sy: 0.84 * s, sz: 0.5 * s };
  }

  if (tree.species === 'cypress') {
    if (layer === 'lower') {
      return { yOffset: 1.45 * s, xOffset: 0.02 * s, zOffset: 0, sx: 0.6 * s, sy: 1.1 * s, sz: 0.6 * s };
    }
    if (layer === 'mid') {
      return { yOffset: 2.45 * s, xOffset: -0.02 * s, zOffset: 0.02 * s, sx: 0.52 * s, sy: 1.22 * s, sz: 0.52 * s };
    }
    return { yOffset: 3.5 * s, xOffset: 0, zOffset: 0, sx: 0.34 * s, sy: 1.12 * s, sz: 0.34 * s };
  }

  // Oak: rich spreading layered silhouette
  if (layer === 'lower') {
    return { yOffset: 1.72 * s, xOffset: 0.16 * s, zOffset: -0.1 * s, sx: 1.32 * s, sy: 0.82 * s, sz: 1.26 * s };
  }
  if (layer === 'mid') {
    return { yOffset: 2.35 * s, xOffset: -0.14 * s, zOffset: 0.12 * s, sx: 1.18 * s, sy: 0.86 * s, sz: 1.14 * s };
  }
  return { yOffset: 2.95 * s, xOffset: 0.04 * s, zOffset: 0.02 * s, sx: 0.86 * s, sy: 0.74 * s, sz: 0.84 * s };
}

/**
 * Builds a realistic, mobile-safe 3D valley terrain and organic nature group with
 * InstancedMesh multi-layered trees, weathered boulders, meadow grass tufts,
 * weathered stone plaza, and procedural CanvasTexture maps.
 */
export function buildRealisticNatureTerrainGroup(layout: RealisticNatureLayout): THREE.Group {
  const safeLayout =
    layout &&
    layout.config &&
    Array.isArray(layout.trees) &&
    Array.isArray(layout.boulders) &&
    Array.isArray(layout.grassTufts)
      ? layout
      : computeRealisticNatureLayout(layout?.config);

  const { settlementRadius, worldRadius, seed } = safeLayout.config;
  const root = new THREE.Group();
  root.name = REALISTIC_NATURE_TERRAIN_ROOT_NAME;

  const maps = createProceduralTerrainTextures(seed);
  const disposableTextures: THREE.Texture[] = [];
  if (maps.albedoMap) disposableTextures.push(maps.albedoMap);
  if (maps.bumpMap) disposableTextures.push(maps.bumpMap);
  if (maps.plazaMap) disposableTextures.push(maps.plazaMap);
  if (maps.plazaBumpMap) disposableTextures.push(maps.plazaBumpMap);
  if (maps.roadMap && maps.roadMap !== maps.plazaMap) disposableTextures.push(maps.roadMap);
  if (maps.roadBumpMap) disposableTextures.push(maps.roadBumpMap);
  if (maps.farmlandMap) disposableTextures.push(maps.farmlandMap);

  // 1. Rolling Textured Valley Terrain
  const terrainMesh = buildTerrainMesh(
    settlementRadius,
    worldRadius,
    seed,
    maps.albedoMap,
    maps.bumpMap,
  );
  root.add(terrainMesh);

  // 2. Stepped Citadel Terrace, Cobblestone Plaza, Radial Avenues, Ring Street & Plot Foundation Pads
  const plazaGroup = buildSettlementPlazaGroup(
    settlementRadius,
    seed,
    maps.plazaMap,
    maps.plazaBumpMap,
    maps.roadMap,
    maps.roadBumpMap,
    maps.farmlandMap,
  );
  root.add(plazaGroup);

  // 3. Multi-Layered Realistic Trees (InstancedMeshes)
  const treeCount = safeLayout.trees.length;
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 1.85, 7);
  trunkGeo.translate(0, 0.9, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#5a3f28',
    roughness: 0.94,
    metalness: 0.02,
  });
  const trunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeCount));
  trunksMesh.name = 'natural_tree_trunks_instanced';
  trunksMesh.count = treeCount;
  trunksMesh.castShadow = true;
  trunksMesh.receiveShadow = true;

  const lowerCanopyGeo = createSculptedFoliageGeometry(seed + 11, 0.82, 1);
  const midCanopyGeo = createSculptedFoliageGeometry(seed + 23, 0.78, 1);
  const topCanopyGeo = createSculptedFoliageGeometry(seed + 37, 0.72, 1);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });

  const lowerCanopyMesh = new THREE.InstancedMesh(lowerCanopyGeo, canopyMat, Math.max(1, treeCount));
  lowerCanopyMesh.name = 'natural_tree_canopy_lower_instanced';
  lowerCanopyMesh.count = treeCount;
  lowerCanopyMesh.castShadow = true;
  lowerCanopyMesh.receiveShadow = true;
  lowerCanopyMesh.frustumCulled = false;

  const midCanopyMesh = new THREE.InstancedMesh(midCanopyGeo, canopyMat, Math.max(1, treeCount));
  midCanopyMesh.name = 'natural_tree_canopy_mid_instanced';
  midCanopyMesh.count = treeCount;
  midCanopyMesh.castShadow = true;
  midCanopyMesh.receiveShadow = true;
  midCanopyMesh.frustumCulled = false;

  const topCanopyMesh = new THREE.InstancedMesh(topCanopyGeo, canopyMat, Math.max(1, treeCount));
  topCanopyMesh.name = 'natural_tree_canopy_top_instanced';
  topCanopyMesh.count = treeCount;
  topCanopyMesh.castShadow = true;
  topCanopyMesh.receiveShadow = true;
  topCanopyMesh.frustumCulled = false;

  const swayPhases = new Float32Array(treeCount);
  const lowerTransforms: CanopyLayerTransforms = {
    basePos: new Float32Array(treeCount * 3),
    baseRot: new Float32Array(treeCount * 3),
    baseScale: new Float32Array(treeCount * 3),
  };
  const midTransforms: CanopyLayerTransforms = {
    basePos: new Float32Array(treeCount * 3),
    baseRot: new Float32Array(treeCount * 3),
    baseScale: new Float32Array(treeCount * 3),
  };
  const topTransforms: CanopyLayerTransforms = {
    basePos: new Float32Array(treeCount * 3),
    baseRot: new Float32Array(treeCount * 3),
    baseScale: new Float32Array(treeCount * 3),
  };

  for (let i = 0; i < treeCount; i += 1) {
    const tree = safeLayout.trees[i];
    const leanX = Math.sin(tree.swayPhase) * 0.04;
    const leanZ = Math.cos(tree.swayPhase * 1.3) * 0.04;
    const trunkScaleY =
      tree.species === 'cypress'
        ? tree.scale * 1.15
        : tree.species === 'pine'
          ? tree.scale * 1.08
          : tree.scale * 0.96;

    // Trunk matrix (embedded slightly into ground so never floats on slopes)
    _scratchObj.position.set(tree.x, tree.y - 0.08, tree.z);
    _scratchObj.rotation.set(leanX, tree.rotationY, leanZ);
    _scratchObj.scale.set(tree.scale, trunkScaleY, tree.scale);
    _scratchObj.updateMatrix();
    trunksMesh.setMatrixAt(i, _scratchObj.matrix);

    swayPhases[i] = tree.swayPhase;
    _scratchColor.set(tree.foliageTintHex);

    const cosR = Math.cos(tree.rotationY);
    const sinR = Math.sin(tree.rotationY);

    // Lower canopy
    const lp = getTreeCanopyProfile(tree, 'lower');
    const lx = tree.x + lp.xOffset * cosR - lp.zOffset * sinR;
    const lz = tree.z + lp.xOffset * sinR + lp.zOffset * cosR;
    const ly = tree.y + lp.yOffset;
    lowerTransforms.basePos[i * 3] = lx;
    lowerTransforms.basePos[i * 3 + 1] = ly;
    lowerTransforms.basePos[i * 3 + 2] = lz;
    lowerTransforms.baseRot[i * 3] = leanX * 0.6;
    lowerTransforms.baseRot[i * 3 + 1] = tree.rotationY;
    lowerTransforms.baseRot[i * 3 + 2] = leanZ * 0.6;
    lowerTransforms.baseScale[i * 3] = lp.sx;
    lowerTransforms.baseScale[i * 3 + 1] = lp.sy;
    lowerTransforms.baseScale[i * 3 + 2] = lp.sz;

    _scratchObj.position.set(lx, ly, lz);
    _scratchObj.rotation.set(leanX * 0.6, tree.rotationY, leanZ * 0.6);
    _scratchObj.scale.set(lp.sx, lp.sy, lp.sz);
    _scratchObj.updateMatrix();
    lowerCanopyMesh.setMatrixAt(i, _scratchObj.matrix);
    _colorA.copy(_scratchColor).multiplyScalar(0.82);
    lowerCanopyMesh.setColorAt(i, _colorA);

    // Mid canopy
    const mp = getTreeCanopyProfile(tree, 'mid');
    const mx = tree.x + mp.xOffset * cosR - mp.zOffset * sinR;
    const mz = tree.z + mp.xOffset * sinR + mp.zOffset * cosR;
    const my = tree.y + mp.yOffset;
    midTransforms.basePos[i * 3] = mx;
    midTransforms.basePos[i * 3 + 1] = my;
    midTransforms.basePos[i * 3 + 2] = mz;
    midTransforms.baseRot[i * 3] = leanX * 0.8;
    midTransforms.baseRot[i * 3 + 1] = tree.rotationY + 0.85;
    midTransforms.baseRot[i * 3 + 2] = leanZ * 0.8;
    midTransforms.baseScale[i * 3] = mp.sx;
    midTransforms.baseScale[i * 3 + 1] = mp.sy;
    midTransforms.baseScale[i * 3 + 2] = mp.sz;

    _scratchObj.position.set(mx, my, mz);
    _scratchObj.rotation.set(leanX * 0.8, tree.rotationY + 0.85, leanZ * 0.8);
    _scratchObj.scale.set(mp.sx, mp.sy, mp.sz);
    _scratchObj.updateMatrix();
    midCanopyMesh.setMatrixAt(i, _scratchObj.matrix);
    midCanopyMesh.setColorAt(i, _scratchColor);

    // Top sunlit crown
    const tp = getTreeCanopyProfile(tree, 'top');
    const tx = tree.x + tp.xOffset * cosR - tp.zOffset * sinR;
    const tz = tree.z + tp.xOffset * sinR + tp.zOffset * cosR;
    const ty = tree.y + tp.yOffset;
    topTransforms.basePos[i * 3] = tx;
    topTransforms.basePos[i * 3 + 1] = ty;
    topTransforms.basePos[i * 3 + 2] = tz;
    topTransforms.baseRot[i * 3] = leanX;
    topTransforms.baseRot[i * 3 + 1] = tree.rotationY + 1.7;
    topTransforms.baseRot[i * 3 + 2] = leanZ;
    topTransforms.baseScale[i * 3] = tp.sx;
    topTransforms.baseScale[i * 3 + 1] = tp.sy;
    topTransforms.baseScale[i * 3 + 2] = tp.sz;

    _scratchObj.position.set(tx, ty, tz);
    _scratchObj.rotation.set(leanX, tree.rotationY + 1.7, leanZ);
    _scratchObj.scale.set(tp.sx, tp.sy, tp.sz);
    _scratchObj.updateMatrix();
    topCanopyMesh.setMatrixAt(i, _scratchObj.matrix);
    _colorB.copy(_scratchColor).offsetHSL(0.015, 0.04, 0.08);
    topCanopyMesh.setColorAt(i, _colorB);
  }

  trunksMesh.instanceMatrix.needsUpdate = true;
  trunksMesh.computeBoundingSphere();

  lowerCanopyMesh.instanceMatrix.needsUpdate = true;
  if (lowerCanopyMesh.instanceColor) lowerCanopyMesh.instanceColor.needsUpdate = true;
  lowerCanopyMesh.computeBoundingSphere();

  midCanopyMesh.instanceMatrix.needsUpdate = true;
  if (midCanopyMesh.instanceColor) midCanopyMesh.instanceColor.needsUpdate = true;
  midCanopyMesh.computeBoundingSphere();

  topCanopyMesh.instanceMatrix.needsUpdate = true;
  if (topCanopyMesh.instanceColor) topCanopyMesh.instanceColor.needsUpdate = true;
  topCanopyMesh.computeBoundingSphere();

  root.add(trunksMesh, lowerCanopyMesh, midCanopyMesh, topCanopyMesh);

  // 4. Weathered Boulders (InstancedMesh)
  const boulderCount = safeLayout.boulders.length;
  const boulderGeo = createSculptedBoulderGeometry(seed + 53);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const bouldersMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, Math.max(1, boulderCount));
  bouldersMesh.name = 'natural_boulders_instanced';
  bouldersMesh.count = boulderCount;
  bouldersMesh.castShadow = true;
  bouldersMesh.receiveShadow = true;

  for (let i = 0; i < boulderCount; i += 1) {
    const b = safeLayout.boulders[i];
    _scratchObj.position.set(b.x, b.y + b.scaleY * 0.25, b.z);
    _scratchObj.rotation.set((i % 3) * 0.08, b.rotationY, ((i + 1) % 3) * 0.06);
    _scratchObj.scale.set(b.scaleX, b.scaleY, b.scaleZ);
    _scratchObj.updateMatrix();
    bouldersMesh.setMatrixAt(i, _scratchObj.matrix);
    _scratchColor.set(b.rockTintHex);
    bouldersMesh.setColorAt(i, _scratchColor);
  }
  bouldersMesh.instanceMatrix.needsUpdate = true;
  if (bouldersMesh.instanceColor) bouldersMesh.instanceColor.needsUpdate = true;
  bouldersMesh.computeBoundingSphere();
  root.add(bouldersMesh);

  // 5. Meadow Grass Tufts (InstancedMesh)
  const grassCount = safeLayout.grassTufts.length;
  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, Math.max(1, grassCount));
  grassMesh.name = 'natural_grass_tufts_instanced';
  grassMesh.count = grassCount;
  grassMesh.receiveShadow = true;
  grassMesh.frustumCulled = false;

  const grassPos = new Float32Array(grassCount * 3);
  const grassRotY = new Float32Array(grassCount);
  const grassScale = new Float32Array(grassCount);

  for (let i = 0; i < grassCount; i += 1) {
    const g = safeLayout.grassTufts[i];
    grassPos[i * 3] = g.x;
    grassPos[i * 3 + 1] = g.y;
    grassPos[i * 3 + 2] = g.z;
    grassRotY[i] = g.rotationY;
    grassScale[i] = g.scale;

    _scratchObj.position.set(g.x, g.y, g.z);
    _scratchObj.rotation.set(0, g.rotationY, 0);
    _scratchObj.scale.setScalar(g.scale);
    _scratchObj.updateMatrix();
    grassMesh.setMatrixAt(i, _scratchObj.matrix);
    _scratchColor.set(g.tintHex);
    grassMesh.setColorAt(i, _scratchColor);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  root.add(grassMesh);

  const swayData: CanopySwayData = {
    count: treeCount,
    swayPhases,
    lower: lowerTransforms,
    mid: midTransforms,
    top: topTransforms,
    grassCount,
    grassPos,
    grassRotY,
    grassScale,
  };

  root.userData.disposableTextures = disposableTextures;
  root.userData.canopySwayData = swayData;

  return root;
}

function applyCanopySwayLayer(
  mesh: THREE.InstancedMesh,
  count: number,
  layer: CanopyLayerTransforms,
  swayPhases: Float32Array,
  elapsedSeconds: number,
  amplitude: number,
): void {
  const limit = Math.min(mesh.count, count);
  for (let i = 0; i < limit; i += 1) {
    const i3 = i * 3;
    const phase = swayPhases[i];
    const swayX = Math.sin(elapsedSeconds * 1.25 + phase) * amplitude;
    const swayZ = Math.cos(elapsedSeconds * 0.95 + phase * 1.3) * (amplitude * 0.78);

    _scratchObj.position.set(
      layer.basePos[i3] + swayZ * 1.4,
      layer.basePos[i3 + 1],
      layer.basePos[i3 + 2] + swayX * 1.4,
    );
    _scratchObj.rotation.set(
      layer.baseRot[i3] + swayX,
      layer.baseRot[i3 + 1],
      layer.baseRot[i3 + 2] + swayZ,
    );
    _scratchObj.scale.set(
      layer.baseScale[i3],
      layer.baseScale[i3 + 1],
      layer.baseScale[i3 + 2],
    );
    _scratchObj.updateMatrix();
    mesh.setMatrixAt(i, _scratchObj.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Applies subtle, zero-allocation wind sway animation to tree canopy layers and meadow grass tufts.
 */
export function updateRealisticNatureTerrainGroup(
  group: THREE.Group,
  elapsedSeconds: number,
): void {
  if (!group || !Array.isArray(group.children) || group.children.length === 0) {
    return;
  }
  const swayData = group.userData?.canopySwayData as CanopySwayData | undefined;
  if (!swayData) return;

  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;

  for (let c = 0; c < group.children.length; c += 1) {
    const child = group.children[c];
    if (child.name === 'natural_tree_canopy_lower_instanced') {
      applyCanopySwayLayer(
        child as THREE.InstancedMesh,
        swayData.count,
        swayData.lower,
        swayData.swayPhases,
        safeElapsed,
        0.022,
      );
    } else if (child.name === 'natural_tree_canopy_mid_instanced') {
      applyCanopySwayLayer(
        child as THREE.InstancedMesh,
        swayData.count,
        swayData.mid,
        swayData.swayPhases,
        safeElapsed,
        0.036,
      );
    } else if (child.name === 'natural_tree_canopy_top_instanced') {
      applyCanopySwayLayer(
        child as THREE.InstancedMesh,
        swayData.count,
        swayData.top,
        swayData.swayPhases,
        safeElapsed,
        0.052,
      );
    } else if (child.name === 'natural_grass_tufts_instanced') {
      const grassMesh = child as THREE.InstancedMesh;
      const limit = Math.min(grassMesh.count, swayData.grassCount);
      for (let i = 0; i < limit; i += 1) {
        const i3 = i * 3;
        const gx = swayData.grassPos[i3];
        const gy = swayData.grassPos[i3 + 1];
        const gz = swayData.grassPos[i3 + 2];
        const breeze = Math.sin(safeElapsed * 2.1 + gx * 0.35 + gz * 0.25) * 0.085;

        _scratchObj.position.set(gx, gy, gz);
        _scratchObj.rotation.set(breeze, swayData.grassRotY[i], breeze * 0.6);
        _scratchObj.scale.setScalar(swayData.grassScale[i]);
        _scratchObj.updateMatrix();
        grassMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      grassMesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/**
 * Cleanly disposes all geometries, materials, InstancedMesh buffers, and procedural CanvasTextures
 * stored on the group with zero WebGL leaks.
 */
export function disposeRealisticNatureTerrainGroup(group: THREE.Group): void {
  if (!group) return;

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  const storedTextures = group.userData?.disposableTextures;
  if (Array.isArray(storedTextures)) {
    for (let i = 0; i < storedTextures.length; i += 1) {
      const tex = storedTextures[i] as THREE.Texture | undefined;
      if (tex && typeof tex.dispose === 'function') {
        textures.add(tex);
      }
    }
  }

  group.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
      dispose?: () => void;
    };

    if (renderable.geometry) {
      geometries.add(renderable.geometry);
    }

    if (renderable.material) {
      const mats = Array.isArray(renderable.material)
        ? renderable.material
        : [renderable.material];
      for (let i = 0; i < mats.length; i += 1) {
        const mat = mats[i];
        if (!mat) continue;
        materials.add(mat);
        const stdMat = mat as THREE.MeshStandardMaterial;
        const matMaps = [
          stdMat.map,
          stdMat.bumpMap,
          stdMat.normalMap,
          stdMat.roughnessMap,
          stdMat.metalnessMap,
          stdMat.aoMap,
          stdMat.emissiveMap,
          stdMat.alphaMap,
        ];
        for (let m = 0; m < matMaps.length; m += 1) {
          const tex = matMaps[m];
          if (tex && typeof tex.dispose === 'function') {
            textures.add(tex);
          }
        }
      }
    }

    if (obj instanceof THREE.InstancedMesh && typeof obj.dispose === 'function') {
      obj.dispose();
    }
  });

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => mat.dispose());
  textures.forEach((tex) => tex.dispose());

  if (group.userData) {
    group.userData.disposableTextures = [];
    group.userData.canopySwayData = null;
  }

  group.clear();
}
