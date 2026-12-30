/**
 * Mobile Raycast & Terraforming BVH Accelerator (`three-mesh-bvh`)
 *
 * Strictly scoped to the lazy `Planet3D` chunk (NEVER import from `index-*.js`).
 * - Builds safe `MeshBVH` trees with `CENTER` split strategy for fast mobile build/refit.
 * - Attaches `acceleratedRaycast` per-mesh instance (never mutates global `Mesh.prototype`).
 * - Sets `raycaster.firstHitOnly = true` for touch picking and terraforming brush drags.
 * - Uses `bvh.refit()` after vertex displacement during terraforming instead of heavy rebuilds.
 * - Guarantees deterministic `disposeBoundsTree()` + original `raycast` fallback restoration.
 */

import * as THREE from 'three';
import {
  CENTER,
  MeshBVH,
  acceleratedRaycast,
  disposeBoundsTree as bvhDisposeBoundsTree,
} from 'three-mesh-bvh';

type MeshRaycastFn = (
  raycaster: THREE.Raycaster,
  intersects: THREE.Intersection<THREE.Object3D<THREE.Object3DEventMap>>[],
) => void;

interface TerrainBvhMeta {
  vertexCount: number;
  triangleCount: number;
  maxLeafTris: number;
  refitCount: number;
  rebuildCount: number;
}

export interface TerrainBvhBuildOptions {
  /** Maximum triangles per BVH leaf (default 12 on mobile-friendly balanced preset). */
  readonly maxLeafTris?: number;
  /** Skip full finite vertex scan when caller guarantees finite positions. */
  readonly skipFiniteScan?: boolean;
}

export interface TerrainBvhBuildResult {
  readonly ok: boolean;
  readonly bvh: MeshBVH | null;
  readonly reason: 'ok' | 'invalid_geometry' | 'empty_geometry' | 'non_finite_positions' | 'build_failed';
  readonly triangleCount: number;
  readonly vertexCount: number;
}

export interface TerrainBvhRefitResult {
  readonly ok: boolean;
  readonly mode: 'refit' | 'rebuilt' | 'skipped';
  readonly refitCount: number;
}

export interface TerrainBvhStats {
  readonly hasBvh: boolean;
  readonly vertexCount: number;
  readonly triangleCount: number;
  readonly maxLeafTris: number;
  readonly refitCount: number;
  readonly rebuildCount: number;
}

const DEFAULT_MAX_LEAF_TRIS = 12;
const MIN_LEAF_TRIS = 4;
const MAX_LEAF_TRIS = 64;

const _bvhMetaMap = new WeakMap<THREE.BufferGeometry, TerrainBvhMeta>();
const _originalMeshRaycastMap = new WeakMap<THREE.Mesh, MeshRaycastFn>();

function clampMaxLeafTris(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_MAX_LEAF_TRIS;
  const rounded = Math.round(value);
  if (rounded < MIN_LEAF_TRIS) return MIN_LEAF_TRIS;
  if (rounded > MAX_LEAF_TRIS) return MAX_LEAF_TRIS;
  return rounded;
}

function getTriangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.index;
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geometry.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function hasFinitePositions(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): boolean {
  const count = pos.count;
  if (count <= 0) return false;
  // Fast check on typed backing array when available to avoid getter overhead
  if (pos instanceof THREE.BufferAttribute && pos.array) {
    const arr = pos.array;
    const len = Math.min(arr.length, count * pos.itemSize);
    for (let i = 0; i < len; i += 1) {
      if (!Number.isFinite(arr[i])) return false;
    }
    return true;
  }
  for (let i = 0; i < count; i += 1) {
    if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) {
      return false;
    }
  }
  return true;
}

function hasValidIndexRange(
  index: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null,
  vertexCount: number,
): boolean {
  if (!index) return true;
  if (index.count < 3) return false;
  const arr = index.array;
  const len = Math.min(arr.length, index.count);
  for (let i = 0; i < len; i += 1) {
    const idx = arr[i];
    if (!Number.isFinite(idx) || idx < 0 || idx >= vertexCount) {
      return false;
    }
  }
  return true;
}

/**
 * Safely configures a Three.js `Raycaster` for mobile first-hit terrain picking.
 */
export function ensureTerrainBvhRaycaster(
  raycaster: THREE.Raycaster | null | undefined,
): boolean {
  if (!raycaster) return false;
  raycaster.firstHitOnly = true;
  return true;
}

/**
 * Attaches `acceleratedRaycast` to a specific mesh instance while saving its
 * original `raycast` method for deterministic fallback & cleanup.
 */
export function attachAcceleratedRaycastToMesh(mesh: THREE.Mesh | null | undefined): boolean {
  if (!mesh || typeof mesh.raycast !== 'function') return false;
  if (!_originalMeshRaycastMap.has(mesh)) {
    _originalMeshRaycastMap.set(mesh, mesh.raycast);
  }
  mesh.raycast = acceleratedRaycast as unknown as MeshRaycastFn;
  return true;
}

/**
 * Restores a mesh's original Three.js `raycast` implementation if previously wrapped.
 */
export function detachAcceleratedRaycastFromMesh(mesh: THREE.Mesh | null | undefined): boolean {
  if (!mesh) return false;
  const orig = _originalMeshRaycastMap.get(mesh);
  if (!orig) return false;
  mesh.raycast = orig;
  _originalMeshRaycastMap.delete(mesh);
  return true;
}

/**
 * Checks whether a geometry currently has an active `MeshBVH` tree attached.
 */
export function hasTerrainBoundsTree(
  geometry: THREE.BufferGeometry | null | undefined,
): boolean {
  return Boolean(geometry && geometry.boundsTree);
}

/**
 * Builds and attaches a safe `MeshBVH` bounds tree to a terrain `BufferGeometry`.
 * Returns cleanly with `ok: false` on invalid/empty/non-finite geometries so callers
 * can safely fall back to standard Three.js raycasting.
 */
export function buildTerrainBoundsTree(
  geometry: THREE.BufferGeometry | null | undefined,
  options?: TerrainBvhBuildOptions,
): TerrainBvhBuildResult {
  if (!geometry || typeof geometry.getAttribute !== 'function') {
    return { ok: false, bvh: null, reason: 'invalid_geometry', triangleCount: 0, vertexCount: 0 };
  }

  const pos = geometry.getAttribute('position');
  if (!pos || pos.count < 3) {
    disposeTerrainBoundsTree(geometry);
    return { ok: false, bvh: null, reason: 'empty_geometry', triangleCount: 0, vertexCount: pos?.count ?? 0 };
  }

  const triangleCount = getTriangleCount(geometry);
  if (triangleCount <= 0) {
    disposeTerrainBoundsTree(geometry);
    return { ok: false, bvh: null, reason: 'empty_geometry', triangleCount: 0, vertexCount: pos.count };
  }

  if (!options?.skipFiniteScan && !hasFinitePositions(pos)) {
    disposeTerrainBoundsTree(geometry);
    return { ok: false, bvh: null, reason: 'non_finite_positions', triangleCount: 0, vertexCount: pos.count };
  }

  if (!hasValidIndexRange(geometry.index, pos.count)) {
    disposeTerrainBoundsTree(geometry);
    return { ok: false, bvh: null, reason: 'invalid_geometry', triangleCount: 0, vertexCount: pos.count };
  }

  const maxLeafTris = clampMaxLeafTris(options?.maxLeafTris);

  try {
    // Dispose any prior bounds tree cleanly before replacing
    if (geometry.boundsTree) {
      bvhDisposeBoundsTree.call(geometry);
    }

    const bvh = new MeshBVH(geometry, {
      strategy: CENTER,
      maxLeafTris,
      setBoundingBox: true,
    });
    geometry.boundsTree = bvh;

    const prevMeta = _bvhMetaMap.get(geometry);
    _bvhMetaMap.set(geometry, {
      vertexCount: pos.count,
      triangleCount,
      maxLeafTris,
      refitCount: prevMeta?.refitCount ?? 0,
      rebuildCount: (prevMeta?.rebuildCount ?? 0) + 1,
    });

    return {
      ok: true,
      bvh,
      reason: 'ok',
      triangleCount,
      vertexCount: pos.count,
    };
  } catch {
    disposeTerrainBoundsTree(geometry);
    return { ok: false, bvh: null, reason: 'build_failed', triangleCount: 0, vertexCount: pos.count };
  }
}

/**
 * Fast in-place BVH refit after terrain vertex displacement during terraforming.
 * Avoids rebuilding tree topology during touch-drag strokes on mobile.
 * Falls back to a safe rebuild only if geometry topology changed or refit fails.
 */
export function refitTerrainBoundsTree(
  geometry: THREE.BufferGeometry | null | undefined,
  options?: TerrainBvhBuildOptions,
): TerrainBvhRefitResult {
  if (!geometry || typeof geometry.getAttribute !== 'function') {
    return { ok: false, mode: 'skipped', refitCount: 0 };
  }

  const pos = geometry.getAttribute('position');
  if (!pos || pos.count < 3) {
    disposeTerrainBoundsTree(geometry);
    return { ok: false, mode: 'skipped', refitCount: 0 };
  }

  const existingBvh = geometry.boundsTree;
  const meta = _bvhMetaMap.get(geometry);
  const triangleCount = getTriangleCount(geometry);

  if (
    existingBvh &&
    meta &&
    meta.vertexCount === pos.count &&
    meta.triangleCount === triangleCount &&
    typeof existingBvh.refit === 'function'
  ) {
    try {
      existingBvh.refit();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      meta.refitCount += 1;
      return { ok: true, mode: 'refit', refitCount: meta.refitCount };
    } catch {
      // Fall through to safe rebuild
    }
  }

  const rebuilt = buildTerrainBoundsTree(geometry, options);
  const nextMeta = _bvhMetaMap.get(geometry);
  return {
    ok: rebuilt.ok,
    mode: rebuilt.ok ? 'rebuilt' : 'skipped',
    refitCount: nextMeta?.refitCount ?? 0,
  };
}

/**
 * Deterministically disposes a geometry's `MeshBVH` bounds tree and optionally
 * restores the owning mesh's standard Three.js `raycast` method.
 */
export function disposeTerrainBoundsTree(
  geometry: THREE.BufferGeometry | null | undefined,
  mesh?: THREE.Mesh | null,
): void {
  if (mesh) {
    detachAcceleratedRaycastFromMesh(mesh);
  }
  if (!geometry) return;
  try {
    if (geometry.boundsTree) {
      bvhDisposeBoundsTree.call(geometry);
    }
  } catch {
    // Ignore disposal errors on partially initialized objects
  }
  geometry.boundsTree = undefined;
  _bvhMetaMap.delete(geometry);
}

/**
 * Convenience helper to mount BVH + accelerated raycasting on a terrain mesh in one call.
 * Always falls back cleanly to standard Three.js raycasting if BVH build fails.
 */
export function attachTerrainBvhToMesh(
  mesh: THREE.Mesh | null | undefined,
  geometry: THREE.BufferGeometry | null | undefined,
  options?: TerrainBvhBuildOptions,
): TerrainBvhBuildResult {
  const result = buildTerrainBoundsTree(geometry, options);
  if (mesh) {
    if (result.ok) {
      attachAcceleratedRaycastToMesh(mesh);
    } else {
      detachAcceleratedRaycastFromMesh(mesh);
    }
  }
  return result;
}

/**
 * Lightweight diagnostics snapshot for tests and debug panels.
 */
export function getTerrainBvhStats(
  geometry: THREE.BufferGeometry | null | undefined,
): TerrainBvhStats {
  if (!geometry) {
    return {
      hasBvh: false,
      vertexCount: 0,
      triangleCount: 0,
      maxLeafTris: 0,
      refitCount: 0,
      rebuildCount: 0,
    };
  }
  const meta = _bvhMetaMap.get(geometry);
  return {
    hasBvh: Boolean(geometry.boundsTree),
    vertexCount: meta?.vertexCount ?? 0,
    triangleCount: meta?.triangleCount ?? 0,
    maxLeafTris: meta?.maxLeafTris ?? 0,
    refitCount: meta?.refitCount ?? 0,
    rebuildCount: meta?.rebuildCount ?? 0,
  };
}
