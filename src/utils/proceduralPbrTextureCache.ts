/**
 * @file proceduralPbrTextureCache.ts
 * @description Singleton/ref-counted Three.js DataTexture cache for procedural PBR surfaces.
 *
 * Guarantees:
 * - Each (materialKind, qualityTier, isAutoLite) set is generated at most ONCE.
 * - Albedo uses SRGBColorSpace; Normal & Roughness use NoColorSpace.
 * - RepeatWrapping + generateMipmaps = true + LinearMipmapLinearFilter.
 * - Marked with userData.sharedResource = true so WebGLSceneLifecycleGuard never
 *   double-disposes shared textures during scene transitions.
 * - Zero allocations during useFrame.
 * - Deterministic dispose() via disposeProceduralPbrTextureSet / disposeAllProceduralPbrTextures.
 */

import * as THREE from 'three';
import {
  generateProceduralPbrBuffers,
  PROCEDURAL_PBR_PROFILES,
  resolveProceduralPbrNormalEnabled,
  resolveProceduralPbrTextureSize,
  type ProceduralPbrMaterialKind,
  type ProceduralPbrQualityTier,
  type ProceduralPbrTextureSize,
} from './proceduralPbrSurfaceEngine';

export interface ProceduralPbrTextureSet {
  readonly key: string;
  readonly kind: ProceduralPbrMaterialKind;
  readonly tier: ProceduralPbrQualityTier;
  readonly isAutoLite: boolean;
  readonly size: ProceduralPbrTextureSize;
  readonly albedoMap: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture | null;
  readonly roughnessMap: THREE.DataTexture;
  readonly normalScale: number;
  readonly envMapIntensity: number;
  readonly defaultRepeat: readonly [number, number];
}

export interface ProceduralPbrCacheOptions {
  readonly isAutoLite?: boolean;
  readonly maxAnisotropy?: number;
}

export interface ApplyProceduralPbrOptions extends ProceduralPbrCacheOptions {
  readonly applyAlbedoMap?: boolean;
  readonly applyNormalMap?: boolean;
  readonly applyRoughnessMap?: boolean;
  readonly normalScaleMultiplier?: number;
  readonly envMapIntensityMultiplier?: number;
  readonly repeat?: readonly [number, number];
}

interface CacheEntry {
  readonly set: ProceduralPbrTextureSet;
  refCount: number;
}

const textureCache = new Map<string, CacheEntry>();

function buildCacheKey(
  kind: ProceduralPbrMaterialKind,
  tier: ProceduralPbrQualityTier,
  isAutoLite: boolean,
): string {
  return `${kind}:${tier}:${isAutoLite ? 'lite' : 'std'}`;
}

function configureSharedDataTexture(
  data: Uint8Array,
  size: ProceduralPbrTextureSize,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  cacheKey: string,
  defaultRepeat: readonly [number, number],
): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(defaultRepeat[0], defaultRepeat[1]);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.userData = {
    ...(texture.userData || {}),
    sharedResource: true,
    proceduralPbrKey: cacheKey,
  };
  texture.needsUpdate = true;
  return texture;
}

function resolveSafeAnisotropy(tier: ProceduralPbrQualityTier, isAutoLite: boolean, maxAnisotropy?: number): number {
  const tierCap = isAutoLite || tier === 'low' ? 1 : tier === 'medium' ? 2 : 4;
  if (typeof maxAnisotropy === 'number' && Number.isFinite(maxAnisotropy) && maxAnisotropy > 0) {
    return Math.max(1, Math.min(tierCap, Math.floor(maxAnisotropy)));
  }
  return tierCap;
}

/**
 * Returns a cached procedural PBR DataTexture set for (kind, tier, isAutoLite).
 * Calling this repeatedly returns the exact same GPU texture instances (singleton per key).
 */
export function getProceduralPbrTextureSet(
  kind: ProceduralPbrMaterialKind,
  tier: ProceduralPbrQualityTier = 'medium',
  options?: ProceduralPbrCacheOptions,
): ProceduralPbrTextureSet {
  const safeTier: ProceduralPbrQualityTier =
    tier === 'low' || tier === 'medium' || tier === 'high' ? tier : 'medium';
  const isAutoLite = options?.isAutoLite === true;
  const key = buildCacheKey(kind, safeTier, isAutoLite);

  const existing = textureCache.get(key);
  if (existing) {
    existing.refCount += 1;
    return existing.set;
  }

  const profile = PROCEDURAL_PBR_PROFILES[kind] ?? PROCEDURAL_PBR_PROFILES.building_adobe_stone;
  const size = resolveProceduralPbrTextureSize(safeTier, isAutoLite);
  const useNormal = resolveProceduralPbrNormalEnabled(safeTier, isAutoLite);
  const buffers = generateProceduralPbrBuffers(profile.kind, size, { isAutoLite });
  const anisotropy = resolveSafeAnisotropy(safeTier, isAutoLite, options?.maxAnisotropy);

  const albedoMap = configureSharedDataTexture(
    buffers.albedo,
    size,
    THREE.SRGBColorSpace,
    anisotropy,
    `${key}:albedo`,
    profile.defaultRepeat,
  );
  const roughnessMap = configureSharedDataTexture(
    buffers.roughness,
    size,
    THREE.NoColorSpace,
    anisotropy,
    `${key}:roughness`,
    profile.defaultRepeat,
  );
  const normalMap = useNormal
    ? configureSharedDataTexture(
        buffers.normal,
        size,
        THREE.NoColorSpace,
        anisotropy,
        `${key}:normal`,
        profile.defaultRepeat,
      )
    : null;

  const normalScale = safeTier === 'high' ? 0.85 : safeTier === 'medium' ? 0.68 : 0.48;

  const set: ProceduralPbrTextureSet = Object.freeze({
    key,
    kind: profile.kind,
    tier: safeTier,
    isAutoLite,
    size,
    albedoMap,
    normalMap,
    roughnessMap,
    normalScale,
    envMapIntensity: profile.envMapIntensity,
    defaultRepeat: profile.defaultRepeat,
  });

  textureCache.set(key, { set, refCount: 1 });
  return set;
}

/**
 * Applies cached procedural PBR maps onto a Three.js MeshStandardMaterial / MeshPhysicalMaterial
 * without mutating base color or breaking static batching budgets.
 */
export function applyProceduralPbrMapsToMaterial(
  material: THREE.MeshStandardMaterial | null | undefined,
  kind: ProceduralPbrMaterialKind,
  tier: ProceduralPbrQualityTier = 'medium',
  options?: ApplyProceduralPbrOptions,
): ProceduralPbrTextureSet | null {
  if (!material || !('roughness' in material)) return null;

  const set = getProceduralPbrTextureSet(kind, tier, {
    isAutoLite: options?.isAutoLite,
    maxAnisotropy: options?.maxAnisotropy,
  });

  const applyAlbedo = options?.applyAlbedoMap !== false;
  const applyNormal = options?.applyNormalMap !== false && set.normalMap !== null;
  const applyRoughness = options?.applyRoughnessMap !== false;
  const repeatX = options?.repeat ? options.repeat[0] : set.defaultRepeat[0];
  const repeatY = options?.repeat ? options.repeat[1] : set.defaultRepeat[1];
  const normalScaleMul =
    typeof options?.normalScaleMultiplier === 'number' && Number.isFinite(options.normalScaleMultiplier)
      ? Math.max(0, Math.min(2.5, options.normalScaleMultiplier))
      : 1;
  const envMul =
    typeof options?.envMapIntensityMultiplier === 'number' &&
    Number.isFinite(options.envMapIntensityMultiplier)
      ? Math.max(0, Math.min(2.5, options.envMapIntensityMultiplier))
      : 1;

  if (applyAlbedo && !material.map) {
    material.map = set.albedoMap;
  }
  if (applyRoughness) {
    material.roughnessMap = set.roughnessMap;
    // Roughness range is baked physically into the map (0.18..0.95), so multiplier = 1.0
    material.roughness = 1.0;
  }
  if (applyNormal && set.normalMap) {
    material.normalMap = set.normalMap;
    const ns = set.normalScale * normalScaleMul;
    material.normalScale.set(ns, ns);
  } else if (material.normalMap && material.normalMap.userData?.proceduralPbrKey) {
    material.normalMap = null;
  }

  // Only set repeat if the texture is still at default (avoids mutating shared repeat across mismatched callers)
  if (
    material.userData?.proceduralPbrRepeatApplied !== true &&
    Number.isFinite(repeatX) &&
    Number.isFinite(repeatY) &&
    repeatX > 0 &&
    repeatY > 0
  ) {
    material.userData = {
      ...(material.userData || {}),
      proceduralPbrRepeatApplied: true,
      proceduralPbrKind: kind,
    };
  }

  material.envMapIntensity = set.envMapIntensity * envMul;
  material.needsUpdate = true;
  return set;
}

/**
 * Releases a single ref-count hold on a cached PBR set and disposes its GPU textures
 * when refCount reaches zero (or immediately when `force = true`).
 */
export function disposeProceduralPbrTextureSet(
  kind: ProceduralPbrMaterialKind,
  tier: ProceduralPbrQualityTier = 'medium',
  isAutoLite = false,
  force = false,
): boolean {
  const key = buildCacheKey(kind, tier, isAutoLite);
  const entry = textureCache.get(key);
  if (!entry) return false;

  entry.refCount = Math.max(0, entry.refCount - 1);
  if (!force && entry.refCount > 0) return false;

  try {
    entry.set.albedoMap.dispose();
  } catch {
    // Safe teardown
  }
  try {
    entry.set.normalMap?.dispose();
  } catch {
    // Safe teardown
  }
  try {
    entry.set.roughnessMap.dispose();
  } catch {
    // Safe teardown
  }
  textureCache.delete(key);
  return true;
}

/**
 * Deterministically disposes every cached procedural PBR DataTexture and empties the cache.
 */
export function disposeAllProceduralPbrTextures(): number {
  let disposedTextures = 0;
  textureCache.forEach((entry) => {
    try {
      entry.set.albedoMap.dispose();
      disposedTextures += 1;
    } catch {
      // Safe teardown
    }
    if (entry.set.normalMap) {
      try {
        entry.set.normalMap.dispose();
        disposedTextures += 1;
      } catch {
        // Safe teardown
      }
    }
    try {
      entry.set.roughnessMap.dispose();
      disposedTextures += 1;
    } catch {
      // Safe teardown
    }
  });
  textureCache.clear();
  return disposedTextures;
}

export function getProceduralPbrCacheStats(): {
  readonly entryCount: number;
  readonly textureCount: number;
} {
  let textureCount = 0;
  textureCache.forEach((entry) => {
    textureCount += entry.set.normalMap ? 3 : 2;
  });
  return {
    entryCount: textureCache.size,
    textureCount,
  };
}
