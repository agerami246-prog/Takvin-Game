/**
 * Takvin: Architect of Planets — Procedural Low-Poly Tree Archetype Engine with LOD
 *
 * Pure, deterministic, zero-dependency 3D geometry generator inspired by `@dgreenheck/ez-tree`
 * branching silhouettes, engineered specifically for mobile GPU budgets (`InstancedMesh`).
 *
 * Note on `@dgreenheck/ez-tree` compatibility audit:
 * - `@dgreenheck/ez-tree@1.1.0` supports `three >= 0.167`, but carries `~23.9 MB` unpacked
 *   package/texture bloat, which violates the mobile APK & entry-bundle budget guardrails.
 * - Therefore, this pure engine synthesizes equivalent branching Low-Poly trunks and layered
 *   foliage clusters directly in `THREE.BufferGeometry` with zero extra runtime dependencies,
 *   zero external asset requests, SSR/Vitest safety, and deterministic `.dispose()` cleanup.
 *
 * Non-negotiable guarantees:
 * - Zero side effects on import, zero `window`/`document`/`WebGL` dependencies.
 * - Every numeric input guarded with `Number.isFinite` and safely clamped.
 * - Bottom-center ground pivot (`y = 0`) with embedded root collar (`y = -0.10`) so slopes
 *   never reveal floating roots.
 * - Strict triangle budgets: `LOD0 <= 360` tris/tree, `LOD1 <= 110` tris/tree.
 */

import * as THREE from 'three';
import {
  generateAlphaCutFoliageTextureData,
  type StylizedFoliageStyle,
} from './stylizedNatureEngine';

export type TreeSpeciesId =
  | 'temperate_cypress_plane'
  | 'alpine_pine'
  | 'tropical_palm';

export type TreeLodLevel = 'LOD0' | 'LOD1';

export const TREE_SPECIES_LIST: readonly TreeSpeciesId[] = [
  'temperate_cypress_plane',
  'alpine_pine',
  'tropical_palm',
] as const;

export const TREE_LOD_TRIANGLE_BUDGETS: Readonly<Record<TreeLodLevel, number>> = {
  LOD0: 360,
  LOD1: 110,
};

export interface TreeSpeciesProfile {
  readonly id: TreeSpeciesId;
  readonly labelFa: string;
  readonly trunkColorHex: string;
  readonly trunkRoughness: number;
  readonly canopyRoughness: number;
  readonly canopyPalette: readonly string[];
  readonly windBaseY: number;
  readonly windTopY: number;
  readonly windAmplitude: number;
  readonly approxHeight: number;
}

export const TREE_SPECIES_PROFILES: Readonly<Record<TreeSpeciesId, TreeSpeciesProfile>> = {
  temperate_cypress_plane: {
    id: 'temperate_cypress_plane',
    labelFa: 'سرو و چنار معتدل ایران‌شهر',
    trunkColorHex: '#634128',
    trunkRoughness: 0.92,
    canopyRoughness: 0.78,
    canopyPalette: ['#1f7a44', '#2e8b47', '#3f9c4e', '#4d7f3e', '#26683f'],
    windBaseY: 0.72,
    windTopY: 2.48,
    windAmplitude: 0.12,
    approxHeight: 2.42,
  },
  alpine_pine: {
    id: 'alpine_pine',
    labelFa: 'کاج کوهستانی سردسیری',
    trunkColorHex: '#523421',
    trunkRoughness: 0.93,
    canopyRoughness: 0.82,
    canopyPalette: ['#15653a', '#165532', '#1d7843', '#144c2e'],
    windBaseY: 0.56,
    windTopY: 2.72,
    windAmplitude: 0.1,
    approxHeight: 2.66,
  },
  tropical_palm: {
    id: 'tropical_palm',
    labelFa: 'نخل گرمسیری واحه',
    trunkColorHex: '#7c5838',
    trunkRoughness: 0.9,
    canopyRoughness: 0.74,
    canopyPalette: ['#3d9a40', '#4caf50', '#65a30d', '#2f8544'],
    windBaseY: 1.38,
    windTopY: 2.58,
    windAmplitude: 0.17,
    approxHeight: 2.5,
  },
};

export interface TreeArchetypeGeometry {
  readonly species: TreeSpeciesId;
  readonly lod: TreeLodLevel;
  readonly profile: TreeSpeciesProfile;
  readonly trunkGeometry: THREE.BufferGeometry;
  readonly canopyGeometry: THREE.BufferGeometry;
  readonly trunkTriangles: number;
  readonly canopyTriangles: number;
  readonly totalTriangles: number;
  readonly minY: number;
  readonly maxY: number;
  readonly isDisposed: () => boolean;
  readonly dispose: () => void;
}

export interface TreeArchetypeGeometrySet {
  readonly lod: TreeLodLevel;
  readonly archetypes: Readonly<Record<TreeSpeciesId, TreeArchetypeGeometry>>;
  readonly totalTrianglesPerSet: number;
  readonly isDisposed: () => boolean;
  readonly dispose: () => void;
}

export interface TreeSpeciesPlacementInput {
  readonly isIranShahr?: boolean;
  readonly climateCode?: string | null;
  readonly biomeTheme?: string | null;
  readonly elevationY?: number;
  readonly oceanLevel?: number;
  readonly snowLineY?: number;
  readonly arcticWeight?: number;
  readonly desertWeight?: number;
  readonly forestWeight?: number;
  readonly riverBankBlend?: number;
  readonly sampleIndex?: number;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeClimateCode(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase();
}

export function resolveTreeLodLevel(
  graphicsQuality: string | null | undefined,
  isLowSafeMode?: boolean,
): TreeLodLevel {
  if (isLowSafeMode === true || graphicsQuality === 'low') {
    return 'LOD1';
  }
  return 'LOD0';
}

/**
 * Pure deterministic biome/climate/seed tree species selector.
 * - Iran-Shahr prioritizes Persian cypress & plane trees (`temperate_cypress_plane`)
 *   with oasis palms near water and alpine pines on high cold ridges.
 * - Cold climates (`ET`, `EF`, `Dfc`, `Dfd`, `Dwc`, `Dwd`, `Dsc`, `Dsd`, or high elevation)
 *   select `alpine_pine`.
 * - Tropical climates (`Af`, `Am`, `Aw`) and desert/river oases select `tropical_palm`.
 */
export function resolveTreeSpeciesForPlacement(
  input: TreeSpeciesPlacementInput,
): TreeSpeciesId {
  const climate = normalizeClimateCode(input.climateCode);
  const theme = typeof input.biomeTheme === 'string' ? input.biomeTheme.trim().toLowerCase() : '';
  const elevationY = finiteOr(input.elevationY, 12);
  const oceanLevel = finiteOr(input.oceanLevel, 0);
  const snowLineY = finiteOr(input.snowLineY, 68);
  const arcticWeight = clamp(finiteOr(input.arcticWeight, 0), 0, 1);
  const desertWeight = clamp(finiteOr(input.desertWeight, 0), 0, 1);
  const riverBankBlend = clamp(finiteOr(input.riverBankBlend, 0), 0, 1);
  const rawIdx = Math.floor(Math.abs(finiteOr(input.sampleIndex, 0)));
  const isIranShahr = Boolean(input.isIranShahr);

  const heightAboveSea = elevationY - oceanLevel;
  const alpineThreshold = Math.max(oceanLevel + 18, snowLineY - 28);

  const isColdClimate =
    climate === 'ET' ||
    climate === 'EF' ||
    climate === 'DFC' ||
    climate === 'DFD' ||
    climate === 'DWC' ||
    climate === 'DWD' ||
    climate === 'DSC' ||
    climate === 'DSD' ||
    theme === 'arctic' ||
    arcticWeight >= 0.25;

  const isTropicalClimate =
    climate === 'AF' ||
    climate === 'AM' ||
    climate === 'AW' ||
    (theme === 'oceanic' && heightAboveSea < 18);

  // High altitude alpine belt always favors mountain pines
  if (isColdClimate || elevationY >= alpineThreshold) {
    return 'alpine_pine';
  }

  // Oasis palms along desert riverbanks or low tropical shores
  if (
    isTropicalClimate ||
    (desertWeight >= 0.22 && (riverBankBlend >= 0.08 || heightAboveSea < 14))
  ) {
    if (isIranShahr && rawIdx % 5 === 0) {
      return 'temperate_cypress_plane';
    }
    return 'tropical_palm';
  }

  // Iran-Shahr favors iconic Persian cypress & plane trees on plains and river gardens
  if (isIranShahr) {
    if (riverBankBlend >= 0.28 && rawIdx % 4 === 0) {
      return 'tropical_palm';
    }
    if (elevationY >= snowLineY - 40 && rawIdx % 4 === 1) {
      return 'alpine_pine';
    }
    return 'temperate_cypress_plane';
  }

  // Temperate/balanced default blend (with warm coastal palms near sea level)
  if (heightAboveSea >= 0 && heightAboveSea <= 9.5 && riverBankBlend >= 0.16 && rawIdx % 2 === 0) {
    return 'tropical_palm';
  }

  const slot = rawIdx % 5;
  if (slot === 0 || slot === 1 || slot === 2) {
    return 'alpine_pine';
  }
  return 'temperate_cypress_plane';
}

/**
 * Counts triangles safely on indexed or non-indexed BufferGeometry.
 */
export function countGeometryTriangles(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geometry.getAttribute('position');
  if (!pos) return 0;
  return Math.floor(pos.count / 3);
}

/**
 * Self-contained, SSR-safe merger converting all inputs to non-indexed geometries with
 * `position`, `normal`, and optional `color` attributes, disposing temporary parts immediately.
 */
function mergeAndDisposeParts(
  parts: readonly THREE.BufferGeometry[],
  includeVertexColors: boolean,
): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  let totalVertices = 0;

  for (let i = 0; i < parts.length; i += 1) {
    const src = parts[i];
    const nonIndexed = src.index ? src.toNonIndexed() : src.clone();
    src.dispose();

    if (!nonIndexed.getAttribute('normal')) {
      nonIndexed.computeVertexNormals();
    }
    const pos = nonIndexed.getAttribute('position');
    if (pos) {
      totalVertices += pos.count;
      normalized.push(nonIndexed);
    } else {
      nonIndexed.dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  if (totalVertices === 0) {
    return merged;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = includeVertexColors ? new Float32Array(totalVertices * 3) : null;
  const uvs = includeVertexColors ? new Float32Array(totalVertices * 2) : null;

  let writeOffset = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    const geo = normalized[i];
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
    const colAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const count = posAttr.count;

    // Compute per-part local bounds for fallback planar UV mapping so alpha-cut leaf edges wrap each lobe
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    if (uvs && !uvAttr) {
      for (let v = 0; v < count; v += 1) {
        const px = posAttr.getX(v);
        const py = posAttr.getY(v);
        const pz = posAttr.getZ(v);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
    }
    const spanX = Math.max(0.001, maxX - minX);
    const spanY = Math.max(0.001, maxY - minY);
    const spanZ = Math.max(0.001, maxZ - minZ);

    for (let v = 0; v < count; v += 1) {
      const dst = (writeOffset + v) * 3;
      const px = posAttr.getX(v);
      const py = posAttr.getY(v);
      const pz = posAttr.getZ(v);
      positions[dst] = px;
      positions[dst + 1] = py;
      positions[dst + 2] = pz;

      const nx = normAttr.getX(v);
      const ny = normAttr.getY(v);
      const nz = normAttr.getZ(v);
      normals[dst] = nx;
      normals[dst + 1] = ny;
      normals[dst + 2] = nz;

      if (uvs) {
        const uvDst = (writeOffset + v) * 2;
        if (uvAttr) {
          // Remap built-in UVs softly inside [0.06..0.94] so leaf tips stay lush while edges feather out
          uvs[uvDst] = 0.06 + clamp(uvAttr.getX(v), 0, 1) * 0.88;
          uvs[uvDst + 1] = 0.06 + clamp(uvAttr.getY(v), 0, 1) * 0.88;
        } else {
          const ax = Math.abs(nx);
          const ay = Math.abs(ny);
          const az = Math.abs(nz);
          let uRaw = 0.5;
          let vRaw = 0.5;
          if (ay >= ax && ay >= az) {
            uRaw = (px - minX) / spanX;
            vRaw = (pz - minZ) / spanZ;
          } else if (ax >= az) {
            uRaw = (pz - minZ) / spanZ;
            vRaw = (py - minY) / spanY;
          } else {
            uRaw = (px - minX) / spanX;
            vRaw = (py - minY) / spanY;
          }
          // Map inside [0.10..0.90] so every lobe core sits on opaque leaf pixels and outer corners cut organically
          uvs[uvDst] = 0.1 + clamp(uRaw, 0, 1) * 0.8;
          uvs[uvDst + 1] = 0.1 + clamp(vRaw, 0, 1) * 0.8;
        }
      }

      if (colors) {
        if (colAttr) {
          colors[dst] = colAttr.getX(v);
          colors[dst + 1] = colAttr.getY(v);
          colors[dst + 2] = colAttr.getZ(v);
        } else {
          colors[dst] = 1;
          colors[dst + 1] = 1;
          colors[dst + 2] = 1;
        }
      }
    }

    writeOffset += count;
    geo.dispose();
  }

  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Stamps subtle vertical ambient-occlusion luminance into vertex colors (0.76..1.0)
 * so foliage canopies stay bright and vibrant when multiplied with `instanceColor`.
 */
function applyCanopyVerticalShade(
  geo: THREE.BufferGeometry,
  minY: number,
  maxY: number,
  bottomShade = 0.78,
  topShade = 1.0,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  if (!pos) return geo;
  const span = Math.max(0.001, maxY - minY);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const t = clamp((pos.getY(i) - minY) / span, 0, 1);
    const shade = bottomShade + (topShade - bottomShade) * t;
    const warmLift = t * 0.04;
    colors[i * 3] = Math.min(1, shade + warmLift);
    colors[i * 3 + 1] = Math.min(1, shade + warmLift * 0.6);
    colors[i * 3 + 2] = shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a tapered, optionally oriented branch segment from `start` to `end`.
 */
function createBranchSegment(
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  rBottom: number,
  rTop: number,
  radialSegments: number,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3(endX - startX, endY - startY, endZ - startZ);
  const len = Math.max(0.02, dir.length());
  const cyl = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegments, 1, false);
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3((startX + endX) * 0.5, (startY + endY) * 0.5, (startZ + endZ) * 0.5),
    quat,
    new THREE.Vector3(1, 1, 1),
  );
  cyl.applyMatrix4(mat);
  return cyl;
}

/**
 * Builds a sculpted star-skirted low-poly conifer whorl (jagged tips for realistic pine boughs).
 */
function createJaggedPineWhorl(
  baseY: number,
  height: number,
  outerRadius: number,
  innerRadius: number,
  spikes: number,
  phaseOffset: number,
  droop: number,
): THREE.BufferGeometry {
  const ringVerts = spikes * 2;
  const positions: number[] = [];

  const apexY = baseY + height;
  for (let i = 0; i < ringVerts; i += 1) {
    const a0 = phaseOffset + (i / ringVerts) * Math.PI * 2;
    const a1 = phaseOffset + ((i + 1) / ringVerts) * Math.PI * 2;
    const r0 = i % 2 === 0 ? outerRadius : innerRadius;
    const r1 = (i + 1) % 2 === 0 ? outerRadius : innerRadius;
    const y0 = i % 2 === 0 ? baseY - droop : baseY + droop * 0.35;
    const y1 = (i + 1) % 2 === 0 ? baseY - droop : baseY + droop * 0.35;

    const x0 = Math.cos(a0) * r0;
    const z0 = Math.sin(a0) * r0;
    const x1 = Math.cos(a1) * r1;
    const z1 = Math.sin(a1) * r1;

    // Outer sloped face
    positions.push(x0, y0, z0, 0, apexY, 0, x1, y1, z1);
    // Underside cap triangle so looking up from low camera angles is solid
    positions.push(x1, y1, z1, 0, baseY + droop * 0.15, 0, x0, y0, z0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an arched, tapering low-poly palm frond blade radiating from the crown head.
 */
function createPalmFrondBlade(
  originX: number,
  originY: number,
  originZ: number,
  yaw: number,
  length: number,
  maxWidth: number,
  lift: number,
  droop: number,
  segments: number,
): THREE.BufferGeometry {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const sideX = -sinY;
  const sideZ = cosY;

  const positions: number[] = [];

  for (let s = 0; s < segments; s += 1) {
    const t0 = s / segments;
    const t1 = (s + 1) / segments;

    const dist0 = t0 * length;
    const dist1 = t1 * length;
    const y0 = originY + Math.sin(t0 * Math.PI * 0.85) * lift - t0 * t0 * droop;
    const y1 = originY + Math.sin(t1 * Math.PI * 0.85) * lift - t1 * t1 * droop;

    const w0 = Math.sin(Math.min(1, t0 * 1.15 + 0.15) * Math.PI) * maxWidth;
    const w1 = s === segments - 1 ? 0.015 : Math.sin(Math.min(1, t1 * 1.15 + 0.15) * Math.PI) * maxWidth;

    const ridge0 = y0 + 0.055 * (1 - t0 * 0.5);
    const ridge1 = y1 + 0.045 * (1 - t1 * 0.5);

    const cx0 = originX + cosY * dist0;
    const cz0 = originZ + sinY * dist0;
    const cx1 = originX + cosY * dist1;
    const cz1 = originZ + sinY * dist1;

    // Left blade slope
    positions.push(
      cx0, ridge0, cz0,
      cx0 + sideX * w0, y0 - 0.04, cz0 + sideZ * w0,
      cx1 + sideX * w1, y1 - 0.04, cz1 + sideZ * w1,
    );
    positions.push(
      cx0, ridge0, cz0,
      cx1 + sideX * w1, y1 - 0.04, cz1 + sideZ * w1,
      cx1, ridge1, cz1,
    );
    // Right blade slope
    positions.push(
      cx0, ridge0, cz0,
      cx1, ridge1, cz1,
      cx1 - sideX * w1, y1 - 0.04, cz1 - sideZ * w1,
    );
    positions.push(
      cx0, ridge0, cz0,
      cx1 - sideX * w1, y1 - 0.04, cz1 - sideZ * w1,
      cx0 - sideX * w0, y0 - 0.04, cz0 - sideZ * w0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildTemperateCypressPlane(lod: TreeLodLevel): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const canopyParts: THREE.BufferGeometry[] = [];

  if (lod === 'LOD0') {
    // Flared root collar embedded below y=0 for slope safety
    trunkParts.push(createBranchSegment(0, -0.1, 0, 0, 0.24, 0, 0.23, 0.145, 6));
    // Gently curving primary trunk
    trunkParts.push(createBranchSegment(0, 0.2, 0, 0.05, 0.86, 0.03, 0.14, 0.095, 6));
    trunkParts.push(createBranchSegment(0.045, 0.82, 0.028, 0.02, 1.48, -0.02, 0.092, 0.055, 5));

    // 3 ascending forked branches supporting individual crown clusters
    const branches: ReadonlyArray<{
      sx: number;
      sy: number;
      sz: number;
      ex: number;
      ey: number;
      ez: number;
      rB: number;
      rT: number;
    }> = [
      { sx: 0.035, sy: 0.68, sz: 0.02, ex: 0.4, ey: 1.24, ez: 0.2, rB: 0.068, rT: 0.034 },
      { sx: 0.03, sy: 0.78, sz: 0.01, ex: -0.38, ey: 1.32, ez: 0.24, rB: 0.064, rT: 0.032 },
      { sx: 0.025, sy: 0.88, sz: -0.01, ex: -0.06, ey: 1.42, ez: -0.38, rB: 0.062, rT: 0.03 },
    ];
    for (let i = 0; i < branches.length; i += 1) {
      const b = branches[i];
      trunkParts.push(createBranchSegment(b.sx, b.sy, b.sz, b.ex, b.ey, b.ez, b.rB, b.rT, 4));
    }

    // 5 layered irregular low-poly foliage clusters (cypress-plane crown)
    const lobes: ReadonlyArray<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; r: number }> = [
      { x: 0.01, y: 1.56, z: -0.01, sx: 1.05, sy: 1.18, sz: 1.05, r: 0.56 },
      { x: 0.44, y: 1.32, z: 0.22, sx: 1.05, sy: 0.82, sz: 0.96, r: 0.42 },
      { x: -0.42, y: 1.38, z: 0.26, sx: 0.98, sy: 0.84, sz: 0.96, r: 0.41 },
      { x: -0.08, y: 1.46, z: -0.4, sx: 1.02, sy: 0.8, sz: 0.95, r: 0.4 },
      { x: 0.02, y: 2.08, z: 0.02, sx: 0.84, sy: 1.06, sz: 0.84, r: 0.36 },
    ];
    for (let i = 0; i < lobes.length; i += 1) {
      const l = lobes[i];
      const puff = new THREE.OctahedronGeometry(l.r, 1);
      puff.rotateY(i * 0.65);
      puff.rotateX((i % 2 === 0 ? 1 : -1) * 0.14);
      puff.scale(l.sx, l.sy, l.sz);
      puff.translate(l.x, l.y, l.z);
      canopyParts.push(puff);
    }
  } else {
    // LOD1 ultra-lightweight silhouette
    trunkParts.push(createBranchSegment(0, -0.1, 0, 0, 1.18, 0, 0.18, 0.08, 4));
    const lower = new THREE.DodecahedronGeometry(0.56, 0);
    lower.scale(1.12, 0.92, 1.06);
    lower.translate(0, 1.34, 0);
    canopyParts.push(lower);
    const upper = new THREE.OctahedronGeometry(0.4, 0);
    upper.scale(0.9, 1.12, 0.9);
    upper.translate(0, 1.96, 0);
    canopyParts.push(upper);
  }

  const trunk = mergeAndDisposeParts(trunkParts, false);
  const canopy = mergeAndDisposeParts(canopyParts, true);
  applyCanopyVerticalShade(canopy, 0.95, 2.45, 0.78, 1.0);
  return { trunk, canopy };
}

function buildAlpinePine(lod: TreeLodLevel): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const canopyParts: THREE.BufferGeometry[] = [];

  if (lod === 'LOD0') {
    // Flared root collar + tall straight tapered trunk
    trunkParts.push(createBranchSegment(0, -0.1, 0, 0, 0.25, 0, 0.22, 0.145, 6));
    trunkParts.push(createBranchSegment(0, 0.2, 0, 0, 1.96, 0, 0.14, 0.04, 5));
    // 2 small angled branch stubs under lower skirt
    trunkParts.push(createBranchSegment(0, 0.56, 0, 0.28, 0.72, 0.08, 0.045, 0.022, 4));
    trunkParts.push(createBranchSegment(0, 0.62, 0, -0.25, 0.77, -0.14, 0.045, 0.022, 4));

    // 3 jagged star-skirted conifer whorls with alternating phase
    canopyParts.push(createJaggedPineWhorl(0.66, 0.92, 0.86, 0.56, 6, 0.0, 0.1));
    canopyParts.push(createJaggedPineWhorl(1.22, 0.88, 0.68, 0.44, 6, Math.PI / 6, 0.08));
    canopyParts.push(createJaggedPineWhorl(1.78, 0.88, 0.46, 0.3, 5, Math.PI / 5, 0.05));
  } else {
    trunkParts.push(createBranchSegment(0, -0.1, 0, 0, 1.1, 0, 0.18, 0.075, 4));
    const lower = new THREE.ConeGeometry(0.76, 1.24, 5);
    lower.translate(0, 1.22, 0);
    canopyParts.push(lower);
    const upper = new THREE.ConeGeometry(0.5, 1.06, 5);
    upper.rotateY(Math.PI / 5);
    upper.translate(0, 2.02, 0);
    canopyParts.push(upper);
  }

  const trunk = mergeAndDisposeParts(trunkParts, false);
  const canopy = mergeAndDisposeParts(canopyParts, true);
  applyCanopyVerticalShade(canopy, 0.56, 2.66, 0.75, 1.0);
  return { trunk, canopy };
}

function buildTropicalPalm(lod: TreeLodLevel): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const canopyParts: THREE.BufferGeometry[] = [];

  if (lod === 'LOD0') {
    // Gracefully curved segmented date-palm trunk with subtle ring swells
    const spine: ReadonlyArray<{ x: number; y: number; z: number; r: number }> = [
      { x: 0.0, y: -0.1, z: 0.0, r: 0.21 },
      { x: 0.02, y: 0.26, z: 0.0, r: 0.145 },
      { x: 0.07, y: 0.66, z: 0.02, r: 0.132 },
      { x: 0.14, y: 1.08, z: 0.04, r: 0.12 },
      { x: 0.2, y: 1.52, z: 0.05, r: 0.108 },
      { x: 0.24, y: 1.94, z: 0.04, r: 0.125 }, // Crown bulge
    ];
    for (let i = 0; i < spine.length - 1; i += 1) {
      const a = spine[i];
      const b = spine[i + 1];
      trunkParts.push(createBranchSegment(a.x, a.y, a.z, b.x, b.y, b.z, a.r, b.r * 0.94, 5));
    }

    const headX = 0.24;
    const headY = 1.96;
    const headZ = 0.04;

    // 7 arched palm fronds radiating from crown head (2 segments each = super crisp low-poly arc)
    const frondCount = 7;
    for (let f = 0; f < frondCount; f += 1) {
      const yaw = (f / frondCount) * Math.PI * 2 + 0.18;
      const len = 1.05 + (f % 2) * 0.16;
      const lift = 0.56 + (f % 3) * 0.07;
      const droop = 0.72 + (f % 2) * 0.12;
      canopyParts.push(createPalmFrondBlade(headX, headY, headZ, yaw, len, 0.22, lift, droop, 2));
    }
    // Small inner heart tuft at apex
    const heart = new THREE.OctahedronGeometry(0.24, 0);
    heart.scale(1.15, 0.78, 1.15);
    heart.translate(headX, headY + 0.08, headZ);
    canopyParts.push(heart);
  } else {
    trunkParts.push(createBranchSegment(0, -0.1, 0, 0.1, 0.95, 0.02, 0.18, 0.12, 4));
    trunkParts.push(createBranchSegment(0.09, 0.92, 0.02, 0.22, 1.92, 0.04, 0.12, 0.09, 4));
    const headX = 0.22;
    const headY = 1.94;
    const headZ = 0.04;
    for (let f = 0; f < 4; f += 1) {
      const yaw = (f / 4) * Math.PI * 2 + 0.35;
      canopyParts.push(createPalmFrondBlade(headX, headY, headZ, yaw, 1.08, 0.26, 0.52, 0.68, 1));
    }
  }

  const trunk = mergeAndDisposeParts(trunkParts, false);
  const canopy = mergeAndDisposeParts(canopyParts, true);
  applyCanopyVerticalShade(canopy, 1.55, 2.52, 0.78, 1.0);
  return { trunk, canopy };
}

/**
 * Generates one species' trunk & canopy BufferGeometry pair for the requested LOD.
 * Includes deterministic, idempotent `.dispose()` cleanup.
 */
export function createTreeArchetypeGeometry(
  species: TreeSpeciesId,
  lod: TreeLodLevel = 'LOD0',
): TreeArchetypeGeometry {
  const safeLod: TreeLodLevel = lod === 'LOD1' ? 'LOD1' : 'LOD0';
  const safeSpecies: TreeSpeciesId =
    species === 'alpine_pine' || species === 'tropical_palm'
      ? species
      : 'temperate_cypress_plane';

  const built =
    safeSpecies === 'alpine_pine'
      ? buildAlpinePine(safeLod)
      : safeSpecies === 'tropical_palm'
        ? buildTropicalPalm(safeLod)
        : buildTemperateCypressPlane(safeLod);

  const trunkBox = built.trunk.boundingBox;
  const canopyBox = built.canopy.boundingBox;
  const minY = Math.min(trunkBox?.min.y ?? 0, canopyBox?.min.y ?? 0);
  const maxY = Math.max(trunkBox?.max.y ?? 1, canopyBox?.max.y ?? 1);
  const trunkTriangles = countGeometryTriangles(built.trunk);
  const canopyTriangles = countGeometryTriangles(built.canopy);

  let disposed = false;

  return {
    species: safeSpecies,
    lod: safeLod,
    profile: TREE_SPECIES_PROFILES[safeSpecies],
    trunkGeometry: built.trunk,
    canopyGeometry: built.canopy,
    trunkTriangles,
    canopyTriangles,
    totalTriangles: trunkTriangles + canopyTriangles,
    minY,
    maxY,
    isDisposed: () => disposed,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      built.trunk.dispose();
      built.canopy.dispose();
    },
  };
}

/**
 * Generates all 3 biome tree species for a single LOD level with one shared `.dispose()` handle.
 */
export function createTreeArchetypeGeometrySet(
  lod: TreeLodLevel = 'LOD0',
): TreeArchetypeGeometrySet {
  const safeLod: TreeLodLevel = lod === 'LOD1' ? 'LOD1' : 'LOD0';
  const temperate = createTreeArchetypeGeometry('temperate_cypress_plane', safeLod);
  const alpine = createTreeArchetypeGeometry('alpine_pine', safeLod);
  const palm = createTreeArchetypeGeometry('tropical_palm', safeLod);

  const archetypes: Record<TreeSpeciesId, TreeArchetypeGeometry> = {
    temperate_cypress_plane: temperate,
    alpine_pine: alpine,
    tropical_palm: palm,
  };

  let disposed = false;

  return {
    lod: safeLod,
    archetypes,
    totalTrianglesPerSet:
      temperate.totalTriangles + alpine.totalTriangles + palm.totalTriangles,
    isDisposed: () => disposed,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      temperate.dispose();
      alpine.dispose();
      palm.dispose();
    },
  };
}

interface CachedFoliageTextureEntry {
  texture: THREE.DataTexture;
  refCount: number;
  size: number;
  style: StylizedFoliageStyle;
}

const alphaCutFoliageCache = new Map<string, CachedFoliageTextureEntry>();

/**
 * Acquires a cached, ref-counted `THREE.DataTexture` formatted specifically for Three.js
 * `alphaMap` + `alphaTest: 0.45` (writes the crisp cutout mask into R, G, B, and A because
 * Three.js samples the green channel `.g` for `alphaMap`).
 * Caller MUST pair with `releaseAlphaCutFoliageDataTexture(tex)` on unmount.
 */
export function acquireAlphaCutFoliageDataTexture(
  size: 128 | 256 = 128,
  style: StylizedFoliageStyle = 'cypress',
): THREE.DataTexture {
  const safeSize: 128 | 256 = size >= 256 ? 256 : 128;
  const safeStyle: StylizedFoliageStyle = style === 'broadleaf' ? 'broadleaf' : 'cypress';
  const key = `${safeStyle}_${safeSize}`;
  const existing = alphaCutFoliageCache.get(key);
  if (existing) {
    existing.refCount += 1;
    return existing.texture;
  }

  const rawRgba = generateAlphaCutFoliageTextureData(safeSize, safeStyle);
  const packedAlphaMap = new Uint8Array(rawRgba.length);
  for (let i = 0; i < rawRgba.length; i += 4) {
    const a = rawRgba[i + 3];
    packedAlphaMap[i] = a;
    packedAlphaMap[i + 1] = a;
    packedAlphaMap[i + 2] = a;
    packedAlphaMap[i + 3] = 255;
  }

  const texture = new THREE.DataTexture(packedAlphaMap, safeSize, safeSize, THREE.RGBAFormat);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  texture.userData = {
    ...(texture.userData || {}),
    sharedResource: true,
    stylizedFoliageKey: key,
  };

  alphaCutFoliageCache.set(key, {
    texture,
    refCount: 1,
    size: safeSize,
    style: safeStyle,
  });
  return texture;
}

/**
 * Decrements ref-count for a cached foliage `DataTexture` and deterministically calls
 * `.dispose()` once no active material holds it.
 */
export function releaseAlphaCutFoliageDataTexture(
  texture: THREE.DataTexture | null | undefined,
): void {
  if (!texture) return;
  const key = texture.userData?.stylizedFoliageKey as string | undefined;
  if (!key) {
    texture.dispose();
    return;
  }
  const entry = alphaCutFoliageCache.get(key);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    alphaCutFoliageCache.delete(key);
    entry.texture.dispose();
  }
}

/**
 * Disposes every cached alpha-cut foliage `DataTexture` immediately (for test teardown or context loss).
 */
export function disposeAllAlphaCutFoliageTextures(): void {
  for (const entry of alphaCutFoliageCache.values()) {
    entry.texture.dispose();
  }
  alphaCutFoliageCache.clear();
}

