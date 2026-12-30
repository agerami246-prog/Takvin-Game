import React, { useLayoutEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import {
  buildStaticBatchFromGroup,
  disposeStaticBatchResult,
  type StaticBatchBuildResult,
} from '../utils/staticMeshBatcher';
import type {
  ProceduralPbrMaterialKind,
  ProceduralPbrQualityTier,
} from '../utils/proceduralPbrSurfaceEngine';
import { applyProceduralPbrMapsToMaterial } from '../utils/proceduralPbrTextureCache';
import {
  STATIC_BATCH_WEATHER_CACHE_KEY,
  getSharedWeatherSurfaceUniforms,
  patchWeatherSurfaceIntoShader,
} from '../utils/waterBuoyancyAndWetnessEngine';
import {
  HEIGHT_FOG_CACHE_VERSION,
  getSharedHeightFogUniforms,
  patchHeightFogIntoShader,
} from '../utils/cinematicAtmosphereAndStormEngine';

export interface StaticMergedGroupProps {
  /** Cache/re-batch key. Change only when static geometry, palette, or night threshold changes. */
  batchKey: string;
  /** Whether merged opaque geometry casts shadows (defaults to true, turn off on mobile/low tier). */
  castShadow?: boolean;
  /** Whether merged opaque geometry receives shadows (defaults to true). */
  receiveShadow?: boolean;
  /** Disable batching and render children directly when needed (e.g. debugging). */
  disabled?: boolean;
  /** Optional graphics tier for applying cached procedural PBR maps to merged buckets. */
  pbrQuality?: ProceduralPbrQualityTier;
  /** Optional Auto-Lite flag to drop heavy normal maps and cap texture resolution. */
  isAutoLite?: boolean;
  /** Optional procedural PBR profile attached to the merged `matte` bucket. */
  mattePbrKind?: ProceduralPbrMaterialKind;
  /** Optional procedural PBR profile attached to the merged `metal` bucket. */
  metalPbrKind?: ProceduralPbrMaterialKind;
  /** Optional subtle base contact darkening [0..0.4] baked into bottom seam vertices (0 extra draw calls). */
  baseContactDarkening?: number;
  children: React.ReactNode;
}

/**
 * Declarative R3F wrapper that merges static child `<mesh>` primitives inside a group
 * into at most 3 batched draw calls (`matte`, `metal`, `emissive`) while preserving:
 * - React/R3F reconciliation (source meshes are simply marked `visible = false`, never unmounted)
 * - Parent `<group onClick / onPointerOver>` event bubbling (merged meshes render as JSX `<mesh>`)
 * - Animated, transparent, textured, `InstancedMesh`, and `userData={{ noBatch: true }}` children
 * - Cached shared procedural PBR maps on merged matte/metal buckets (0 extra draw calls)
 * - Deterministic `.dispose()` cleanup on unmount and re-batch
 */
export const StaticMergedGroup: React.FC<StaticMergedGroupProps> = ({
  batchKey,
  castShadow = true,
  receiveShadow = true,
  disabled = false,
  pbrQuality,
  isAutoLite = false,
  mattePbrKind,
  metalPbrKind,
  baseContactDarkening,
  children,
}) => {
  const sourceGroupRef = useRef<THREE.Group | null>(null);
  const [batchResult, setBatchResult] = useState<StaticBatchBuildResult | null>(null);

  useLayoutEffect(() => {
    const sourceRoot = sourceGroupRef.current;
    if (!sourceRoot || disabled) {
      setBatchResult((prev) => {
        if (prev) disposeStaticBatchResult(prev, true);
        return null;
      });
      return;
    }

    const usePbrMaps = Boolean(pbrQuality && (mattePbrKind || metalPbrKind));
    const result = buildStaticBatchFromGroup(sourceRoot, {
      castShadow,
      receiveShadow,
      preserveFlatShading: true,
      preserveUv: usePbrMaps,
      baseContactDarkening,
    });

    const sharedWxUniforms = getSharedWeatherSurfaceUniforms();
    const sharedHfUniforms = getSharedHeightFogUniforms();
    for (let i = 0; i < result.entries.length; i += 1) {
      const entry = result.entries[i];
      if (entry.id === 'matte' || entry.id === 'metal') {
        const stdMat = entry.material as THREE.MeshStandardMaterial;
        if (usePbrMaps && pbrQuality) {
          if (entry.id === 'matte' && mattePbrKind) {
            applyProceduralPbrMapsToMaterial(stdMat, mattePbrKind, pbrQuality, {
              isAutoLite,
              applyAlbedoMap: true,
              applyRoughnessMap: true,
              applyNormalMap: true,
            });
          } else if (entry.id === 'metal' && metalPbrKind) {
            applyProceduralPbrMapsToMaterial(stdMat, metalPbrKind, pbrQuality, {
              isAutoLite,
              applyAlbedoMap: true,
              applyRoughnessMap: true,
              applyNormalMap: true,
            });
          }
        }
        stdMat.customProgramCacheKey = () =>
          `${STATIC_BATCH_WEATHER_CACHE_KEY}-${HEIGHT_FOG_CACHE_VERSION}`;
        stdMat.onBeforeCompile = (shader) => {
          const targetShader = shader as unknown as {
            uniforms: Record<string, { value: unknown }>;
            vertexShader: string;
            fragmentShader: string;
          };
          patchWeatherSurfaceIntoShader(targetShader, sharedWxUniforms, {
            includeRipples: false,
          });
          patchHeightFogIntoShader(targetShader, sharedHfUniforms);
        };
      }
    }

    for (let i = 0; i < result.hiddenSourceMeshes.length; i += 1) {
      result.hiddenSourceMeshes[i].visible = false;
    }

    setBatchResult(result);

    return () => {
      disposeStaticBatchResult(result, true);
    };
  }, [
    batchKey,
    castShadow,
    receiveShadow,
    disabled,
    pbrQuality,
    isAutoLite,
    mattePbrKind,
    metalPbrKind,
    baseContactDarkening,
  ]);

  return (
    <group>
      <group ref={sourceGroupRef}>{children}</group>
      {batchResult &&
        batchResult.entries.map((entry) => (
          <mesh
            key={`${batchKey}_${entry.id}`}
            geometry={entry.geometry}
            material={entry.material}
            castShadow={entry.castShadow}
            receiveShadow={entry.receiveShadow}
            frustumCulled
          />
        ))}
    </group>
  );
};

export default StaticMergedGroup;
