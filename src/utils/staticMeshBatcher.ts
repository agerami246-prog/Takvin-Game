/**
 * Pure, SSR/test-safe static geometry batcher for reducing WebGL draw calls.
 *
 * Groups compatible static `THREE.Mesh` objects inside a subtree by material bucket
 * (`matte`, `metal`, `emissive`), bakes local transforms and per-vertex colors,
 * and merges each bucket into a single `BufferGeometry` via `mergeGeometries`.
 *
 * Zero side effects on import, zero window/document/WebGL dependencies.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type StaticBatchBucketId = 'matte' | 'metal' | 'emissive';

export interface StaticBatchEntry {
  readonly id: StaticBatchBucketId;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly sourceCount: number;
}

export interface StaticBatchBuildResult {
  readonly entries: readonly StaticBatchEntry[];
  readonly hiddenSourceMeshes: readonly THREE.Mesh[];
  readonly mergedMeshCount: number;
  readonly drawCallCount: number;
}

export interface StaticBatchOptions {
  /** Allow merged opaque buckets to cast shadows (disable on low/mobile tiers). */
  readonly castShadow?: boolean;
  /** Allow merged opaque buckets to receive shadows. */
  readonly receiveShadow?: boolean;
  /** Use flatShading on merged matte/metal buckets if any source mesh uses flatShading. */
  readonly preserveFlatShading?: boolean;
  /** Optional predicate to exclude extra meshes (e.g. animated refs). */
  readonly shouldSkipMesh?: (mesh: THREE.Mesh) => boolean;
  /** Preserve UV attributes (with planar box fallback if absent) for procedural PBR maps. */
  readonly preserveUv?: boolean;
  /** Optional subtle base contact darkening strength [0..0.4] baked into bottom vertex colors (0 extra draw calls). */
  readonly baseContactDarkening?: number;
}

const _invRootMatrix = new THREE.Matrix4();
const _relativeMatrix = new THREE.Matrix4();
const _scratchColor = new THREE.Color();
const _blackColor = new THREE.Color(0x000000);

function isFiniteMatrix(matrix: THREE.Matrix4): boolean {
  const el = matrix.elements;
  for (let i = 0; i < 16; i += 1) {
    if (!Number.isFinite(el[i])) return false;
  }
  return true;
}

function clampChannel01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampEmissiveChannel(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  // Cap HDR-like brightness so basic vertex colors remain crisp without blowing out to pure white
  return value > 1.35 ? 1.35 : value;
}

function hasAnyMapTexture(material: THREE.Material): boolean {
  const mat = material as THREE.MeshStandardMaterial;
  return Boolean(
    mat.map ||
      mat.normalMap ||
      mat.roughnessMap ||
      mat.metalnessMap ||
      mat.emissiveMap ||
      mat.aoMap ||
      mat.bumpMap ||
      mat.alphaMap ||
      mat.envMap,
  );
}

/**
 * Determines whether a child mesh can safely be merged into a static batch bucket.
 */
export function isMeshBatchEligible(
  mesh: THREE.Object3D,
  shouldSkipMesh?: (mesh: THREE.Mesh) => boolean,
): mesh is THREE.Mesh {
  if (!(mesh instanceof THREE.Mesh)) return false;
  if (mesh instanceof THREE.InstancedMesh) return false;
  if (!mesh.visible) return false;
  if (mesh.userData?.noBatch === true) return false;
  if (shouldSkipMesh && shouldSkipMesh(mesh)) return false;

  const geometry = mesh.geometry;
  if (!geometry || !(geometry instanceof THREE.BufferGeometry)) return false;
  const posAttr = geometry.getAttribute('position');
  if (!posAttr || posAttr.count <= 0) return false;

  const material = mesh.material;
  if (!material || Array.isArray(material)) return false;
  if (material.transparent || material.opacity < 0.99 || !material.colorWrite) return false;
  if (material.depthWrite === false) return false;
  if (material.side === THREE.BackSide || material.side === THREE.DoubleSide) return false;
  if (material instanceof THREE.ShaderMaterial) return false;
  if (hasAnyMapTexture(material)) return false;

  if (
    !(material instanceof THREE.MeshStandardMaterial) &&
    !(material instanceof THREE.MeshBasicMaterial) &&
    !(material instanceof THREE.MeshLambertMaterial) &&
    !(material instanceof THREE.MeshPhongMaterial)
  ) {
    return false;
  }

  return true;
}

/**
 * Checks whether any ancestor between `mesh` and `root` (exclusive) is hidden or marked `noBatch`.
 */
function hasExcludedAncestor(mesh: THREE.Object3D, root: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = mesh.parent;
  while (current && current !== root) {
    if (!current.visible || current.userData?.noBatch === true) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

function classifyMaterialBucket(material: THREE.Material): StaticBatchBucketId {
  if (material instanceof THREE.MeshBasicMaterial) {
    return 'emissive';
  }
  if (material instanceof THREE.MeshStandardMaterial) {
    const emissiveIntensity = Number.isFinite(material.emissiveIntensity)
      ? material.emissiveIntensity
      : 0;
    const hasEmissive =
      emissiveIntensity > 0.2 &&
      !material.emissive.equals(_blackColor) &&
      (material.emissive.r + material.emissive.g + material.emissive.b) > 0.05;
    if (hasEmissive && (emissiveIntensity >= 0.45 || material.toneMapped === false)) {
      return 'emissive';
    }
    const metalness = Number.isFinite(material.metalness) ? material.metalness : 0;
    return metalness >= 0.35 ? 'metal' : 'matte';
  }
  return 'matte';
}

function extractVertexColorRgb(
  material: THREE.Material,
  bucket: StaticBatchBucketId,
): [number, number, number] {
  if (bucket === 'emissive') {
    if (material instanceof THREE.MeshBasicMaterial) {
      return [
        clampChannel01(material.color.r),
        clampChannel01(material.color.g),
        clampChannel01(material.color.b),
      ];
    }
    if (material instanceof THREE.MeshStandardMaterial) {
      const intensity = Number.isFinite(material.emissiveIntensity)
        ? material.emissiveIntensity
        : 0;
      const blend = Math.min(1, Math.max(0.25, intensity * 0.55));
      _scratchColor.copy(material.color).lerp(material.emissive, blend);
      const gain = Math.min(1.25, 0.85 + intensity * 0.2);
      return [
        clampEmissiveChannel(_scratchColor.r * gain),
        clampEmissiveChannel(_scratchColor.g * gain),
        clampEmissiveChannel(_scratchColor.b * gain),
      ];
    }
  }

  const baseColor = (material as THREE.MeshStandardMaterial).color;
  if (baseColor) {
    return [
      clampChannel01(baseColor.r),
      clampChannel01(baseColor.g),
      clampChannel01(baseColor.b),
    ];
  }
  return [1, 1, 1];
}


function prepareBakedGeometry(
  sourceGeo: THREE.BufferGeometry,
  relativeMatrix: THREE.Matrix4,
  rgb: readonly [number, number, number],
  preserveUv = false,
  baseContactDarkening = 0,
  groupMinY = 0,
  preserveVertexColors = false,
): THREE.BufferGeometry | null {
  if (!isFiniteMatrix(relativeMatrix)) return null;

  const working = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const posAttr = working.getAttribute('position');
  if (!posAttr || posAttr.count <= 0) {
    working.dispose();
    return null;
  }

  // Strip non-matching extra attributes so mergeGeometries succeeds across heterogeneous primitives
  const attrNames = Object.keys(working.attributes);
  for (let i = 0; i < attrNames.length; i += 1) {
    const name = attrNames[i];
    if (
      name === 'position' ||
      name === 'normal' ||
      (preserveUv && name === 'uv') ||
      (preserveVertexColors && name === 'color')
    ) {
      continue;
    }
    working.deleteAttribute(name);
  }

  working.applyMatrix4(relativeMatrix);

  const transformedPos = working.getAttribute('position');
  if (!transformedPos || transformedPos.count <= 0) {
    working.dispose();
    return null;
  }

  // Verify no NaN/Infinity leaked into vertex positions
  const posArr = transformedPos.array;
  for (let i = 0; i < posArr.length; i += 1) {
    if (!Number.isFinite(posArr[i])) {
      working.dispose();
      return null;
    }
  }

  if (!working.getAttribute('normal')) {
    working.computeVertexNormals();
  }

  const vertexCount = transformedPos.count;
  if (preserveUv) {
    const existingUv = working.getAttribute('uv');
    if (!existingUv || existingUv.count !== vertexCount || existingUv.itemSize !== 2) {
      const normalAttr = working.getAttribute('normal');
      const uvArray = new Float32Array(vertexCount * 2);
      for (let i = 0; i < vertexCount; i += 1) {
        const px = transformedPos.getX(i);
        const py = transformedPos.getY(i);
        const pz = transformedPos.getZ(i);
        const nx = normalAttr ? Math.abs(normalAttr.getX(i)) : 0;
        const ny = normalAttr ? Math.abs(normalAttr.getY(i)) : 1;
        const nz = normalAttr ? Math.abs(normalAttr.getZ(i)) : 0;
        if (ny >= nx && ny >= nz) {
          uvArray[i * 2] = px;
          uvArray[i * 2 + 1] = pz;
        } else if (nx >= nz) {
          uvArray[i * 2] = pz;
          uvArray[i * 2 + 1] = py;
        } else {
          uvArray[i * 2] = px;
          uvArray[i * 2 + 1] = py;
        }
      }
      working.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
    }
  }



  const existingColorAttr = preserveVertexColors
    ? (working.getAttribute('color') as THREE.BufferAttribute | undefined)
    : undefined;
  const colorArray = new Float32Array(vertexCount * 3);
  const r = rgb[0];
  const g = rgb[1];
  const b = rgb[2];
  const aoStrength =
    Number.isFinite(baseContactDarkening) && baseContactDarkening > 0
      ? Math.min(0.4, baseContactDarkening)
      : 0;
  const aoBandHeight = 0.42;
  for (let i = 0; i < vertexCount; i += 1) {
    let shade = 1;
    if (aoStrength > 0) {
      const hAboveBase = transformedPos.getY(i) - groupMinY;
      if (Number.isFinite(hAboveBase) && hAboveBase < aoBandHeight) {
        const t = hAboveBase <= 0 ? 0 : hAboveBase / aoBandHeight;
        const inv = 1 - t;
        shade = 1 - aoStrength * inv * inv;
      }
    }
    const idx = i * 3;
    if (existingColorAttr && i < existingColorAttr.count) {
      const er = existingColorAttr.getX(i);
      const eg = existingColorAttr.getY(i);
      const eb = existingColorAttr.getZ(i);
      colorArray[idx] = (Number.isFinite(er) ? er : 1) * r * shade;
      colorArray[idx + 1] = (Number.isFinite(eg) ? eg : 1) * g * shade;
      colorArray[idx + 2] = (Number.isFinite(eb) ? eb : 1) * b * shade;
    } else {
      colorArray[idx] = r * shade;
      colorArray[idx + 1] = g * shade;
      colorArray[idx + 2] = b * shade;
    }
  }
  working.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

  return working;
}

/**
 * Inspects a subtree rooted at `root`, builds merged BufferGeometries & materials
 * grouped into at most 3 buckets (`matte`, `metal`, `emissive`), and returns the
 * list of source meshes that should be hidden while the batch is active.
 *
 * Caller MUST call `disposeStaticBatchResult(result)` on cleanup or before re-batching.
 */
export function buildStaticBatchFromGroup(
  root: THREE.Object3D,
  options?: StaticBatchOptions,
): StaticBatchBuildResult {
  root.updateMatrixWorld(true);
  _invRootMatrix.copy(root.matrixWorld).invert();
  if (!isFiniteMatrix(_invRootMatrix)) {
    return {
      entries: [],
      hiddenSourceMeshes: [],
      mergedMeshCount: 0,
      drawCallCount: 0,
    };
  }

  const bucketGeos: Record<StaticBatchBucketId, THREE.BufferGeometry[]> = {
    matte: [],
    metal: [],
    emissive: [],
  };
  const bucketRoughSum: Record<StaticBatchBucketId, number> = {
    matte: 0,
    metal: 0,
    emissive: 0,
  };
  const bucketMetalSum: Record<StaticBatchBucketId, number> = {
    matte: 0,
    metal: 0,
    emissive: 0,
  };
  const bucketFlatShading: Record<StaticBatchBucketId, boolean> = {
    matte: false,
    metal: false,
    emissive: false,
  };
  const bucketCastShadow: Record<StaticBatchBucketId, boolean> = {
    matte: false,
    metal: false,
    emissive: false,
  };
  const bucketReceiveShadow: Record<StaticBatchBucketId, boolean> = {
    matte: false,
    metal: false,
    emissive: false,
  };

  const candidates: Array<{
    mesh: THREE.Mesh;
    bucket: StaticBatchBucketId;
  }> = [];

  root.traverse((obj) => {
    if (obj === root) return;
    if (hasExcludedAncestor(obj, root)) return;
    if (!isMeshBatchEligible(obj, options?.shouldSkipMesh)) return;
    const mat = obj.material as THREE.Material;
    const bucket = classifyMaterialBucket(mat);
    candidates.push({ mesh: obj, bucket });
  });

  // Only batch if at least 2 static meshes exist; otherwise merging adds zero draw-call savings.
  const counts: Record<StaticBatchBucketId, number> = { matte: 0, metal: 0, emissive: 0 };
  for (let i = 0; i < candidates.length; i += 1) {
    counts[candidates[i].bucket] += 1;
  }

  const totalEligibleBuckets =
    (counts.matte >= 2 ? 1 : 0) + (counts.metal >= 2 ? 1 : 0) + (counts.emissive >= 2 ? 1 : 0);
  if (totalEligibleBuckets === 0 && candidates.length < 2) {
    return {
      entries: [],
      hiddenSourceMeshes: [],
      mergedMeshCount: 0,
      drawCallCount: 0,
    };
  }

  const rawDarkening = options?.baseContactDarkening;
  const darkeningStrength =
    typeof rawDarkening === 'number' && Number.isFinite(rawDarkening) && rawDarkening > 0
      ? Math.min(0.4, rawDarkening)
      : 0;

  let groupMinY = 0;
  if (darkeningStrength > 0) {
    let minY = Number.POSITIVE_INFINITY;
    for (let i = 0; i < candidates.length; i += 1) {
      const { mesh, bucket } = candidates[i];
      if (counts[bucket] < 2 || bucket === 'emissive') continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox;
      if (!bb) continue;
      _relativeMatrix.multiplyMatrices(_invRootMatrix, mesh.matrixWorld);
      // Approximate transformed bottom Y safely using box bottom center + Y scale
      const cy = bb.min.y;
      const el = _relativeMatrix.elements;
      const worldMinY = el[13] + el[5] * cy;
      if (Number.isFinite(worldMinY) && worldMinY < minY) {
        minY = worldMinY;
      }
    }
    groupMinY = Number.isFinite(minY) ? minY : 0;
  }

  const hiddenSourceMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const { mesh, bucket } = candidates[i];
    // Skip singleton bucket ONLY if we already leave it standalone (saves extra material allocation).
    // If total candidates >= 2 and bucket has >= 1 while another bucket also exists, merging singletons
    // isn't worse—actually leaving a 1-mesh bucket unmerged avoids allocating a new material for 0 savings!
    if (counts[bucket] < 2) continue;

    _relativeMatrix.multiplyMatrices(_invRootMatrix, mesh.matrixWorld);
    const mat = mesh.material as THREE.Material;
    const rgb = extractVertexColorRgb(mat, bucket);
    const hasMatVertexColors = Boolean((mat as THREE.MeshStandardMaterial).vertexColors);
    const baked = prepareBakedGeometry(
      mesh.geometry,
      _relativeMatrix,
      rgb,
      options?.preserveUv === true,
      bucket === 'emissive' ? 0 : darkeningStrength,
      groupMinY,
      hasMatVertexColors,
    );
    if (!baked) continue;

    bucketGeos[bucket].push(baked);
    hiddenSourceMeshes.push(mesh);

    if (mat instanceof THREE.MeshStandardMaterial) {
      bucketRoughSum[bucket] += Number.isFinite(mat.roughness) ? mat.roughness : 0.78;
      bucketMetalSum[bucket] += Number.isFinite(mat.metalness) ? mat.metalness : 0.1;
      if (mat.flatShading) bucketFlatShading[bucket] = true;
    } else {
      bucketRoughSum[bucket] += 0.8;
      bucketMetalSum[bucket] += 0.08;
    }

    if (mesh.castShadow) bucketCastShadow[bucket] = true;
    if (mesh.receiveShadow) bucketReceiveShadow[bucket] = true;
  }

  const entries: StaticBatchEntry[] = [];
  const allowCastShadow = options?.castShadow !== false;
  const allowReceiveShadow = options?.receiveShadow !== false;
  const preserveFlat = options?.preserveFlatShading !== false;
  const orderedBuckets: readonly StaticBatchBucketId[] = ['matte', 'metal', 'emissive'];

  for (let i = 0; i < orderedBuckets.length; i += 1) {
    const bucket = orderedBuckets[i];
    const geos = bucketGeos[bucket];
    if (geos.length === 0) continue;

    const merged = mergeGeometries(geos, false);
    for (let g = 0; g < geos.length; g += 1) {
      geos[g].dispose();
    }

    if (!merged) {
      continue;
    }
    merged.computeBoundingSphere();
    merged.computeBoundingBox();

    const count = geos.length;
    let material: THREE.Material;
    if (bucket === 'emissive') {
      material = new THREE.MeshBasicMaterial({
        vertexColors: true,
        toneMapped: false,
      });
    } else {
      const avgRough = clampChannel01(bucketRoughSum[bucket] / count);
      const avgMetal = clampChannel01(bucketMetalSum[bucket] / count);
      material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: Math.max(0.18, avgRough),
        metalness: avgMetal,
        flatShading: preserveFlat ? bucketFlatShading[bucket] : false,
      });
    }

    entries.push({
      id: bucket,
      geometry: merged,
      material,
      castShadow: bucket !== 'emissive' && allowCastShadow && bucketCastShadow[bucket],
      receiveShadow: bucket !== 'emissive' && allowReceiveShadow && bucketReceiveShadow[bucket],
      sourceCount: count,
    });
  }

  // Only hide source meshes if their bucket actually produced a merged mesh
  const producedBuckets = new Set<StaticBatchBucketId>();
  for (let i = 0; i < entries.length; i += 1) {
    producedBuckets.add(entries[i].id);
  }
  const finalHidden: THREE.Mesh[] = [];
  if (producedBuckets.size > 0) {
    for (let i = 0; i < hiddenSourceMeshes.length; i += 1) {
      const m = hiddenSourceMeshes[i];
      const bucket = classifyMaterialBucket(m.material as THREE.Material);
      if (producedBuckets.has(bucket)) {
        finalHidden.push(m);
      }
    }
  }

  return {
    entries,
    hiddenSourceMeshes: finalHidden,
    mergedMeshCount: finalHidden.length,
    drawCallCount: entries.length,
  };
}

/**
 * Deterministically disposes every merged BufferGeometry and created Material
 * and restores visibility on hidden source meshes if requested.
 */
export function disposeStaticBatchResult(
  result: StaticBatchBuildResult | null | undefined,
  restoreSourceVisibility = true,
): void {
  if (!result) return;

  if (restoreSourceVisibility) {
    for (let i = 0; i < result.hiddenSourceMeshes.length; i += 1) {
      const mesh = result.hiddenSourceMeshes[i];
      if (mesh) {
        mesh.visible = true;
      }
    }
  }

  for (let i = 0; i < result.entries.length; i += 1) {
    const entry = result.entries[i];
    try {
      entry.geometry?.dispose?.();
    } catch {
      // Safe no-op during teardown
    }
    try {
      entry.material?.dispose?.();
    } catch {
      // Safe no-op during teardown
    }
  }
}
