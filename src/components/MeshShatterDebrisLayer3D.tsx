/**
 * Shared 3D Mesh Shatter & Debris InstancedMesh Layer (Strictly 1 Draw Call, Zero-Allocation)
 *
 * Renders all 4 physical debris materials (`stone_masonry`, `wood_timber`, `crystal_shield`,
 * `obsidian_boss`) inside a single low-poly fractured `InstancedMesh` with `flatShading: true`
 * and per-instance colors written directly into typed GPU buffers (`instanceMatrix.array` /
 * `instanceColor.array`) — zero new `pointLight`s and deterministic `.dispose()` on unmount.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MAX_SHATTER_DEBRIS,
  resetShatterDebrisPoolInPlace,
  resolveShatterDebrisCapacity,
  setShatterDebrisPoolCapacityInPlace,
  stepShatterDebrisPoolInPlace,
  writeShatterDebrisMatricesInPlace,
  type ShatterDebrisPool,
  type ShatterQualityTier,
} from '../utils/meshShatterDebrisEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';

export interface MeshShatterDebrisLayer3DProps {
  readonly poolRef: React.MutableRefObject<ShatterDebrisPool>;
  readonly graphicsQuality?: ShatterQualityTier;
  readonly thermalPresetId?: ThermalPresetId;
  readonly isAutoLite?: boolean;
  readonly renderOrder?: number;
}

/**
 * Builds a single irregular low-poly fractured rock/shard geometry (no external assets).
 * Displacing dodecahedron vertices deterministically yields crisp broken facets.
 */
function buildFracturedShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.115, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    // Deterministic vertex perturbation for organic broken-chunk silhouette
    const h = Math.sin(px * 31.7 + py * 47.3 + pz * 23.1);
    const scale = 0.8 + Math.abs(h) * 0.42;
    pos.setXYZ(i, px * scale * 1.12, py * scale * 0.92, pz * scale * 1.04);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export const MeshShatterDebrisLayer3D: React.FC<MeshShatterDebrisLayer3DProps> = ({
  poolRef,
  graphicsQuality = 'medium',
  thermalPresetId = 'balanced',
  isAutoLite = false,
  renderOrder = 6,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const lastCountRef = useRef<number>(0);

  const { shardGeo, shardMat } = useMemo(() => {
    const geo = buildFracturedShardGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.68,
      metalness: 0.16,
      flatShading: true,
      toneMapped: true,
    });
    return { shardGeo: geo, shardMat: mat };
  }, []);

  // Pre-allocate instanceColor typed buffer once so per-frame updates never allocate
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!mesh.instanceColor) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX_SHATTER_DEBRIS * 3),
        3,
      );
    }
    mesh.count = 0;
    mesh.visible = false;
    lastCountRef.current = 0;
  }, []);

  // Sync adaptive pool capacity cleanly on quality / thermal / Auto-Lite changes
  useEffect(() => {
    const targetCap = resolveShatterDebrisCapacity(
      graphicsQuality,
      isAutoLite,
      thermalPresetId,
    );
    setShatterDebrisPoolCapacityInPlace(poolRef.current, targetCap);
  }, [poolRef, graphicsQuality, isAutoLite, thermalPresetId]);

  // Deterministic cleanup & GPU disposal on unmount
  useEffect(() => {
    const pool = poolRef.current;
    return () => {
      resetShatterDebrisPoolInPlace(pool);
      shardGeo.dispose();
      shardMat.dispose();
    };
  }, [poolRef, shardGeo, shardMat]);

  useFrame((_, rawDelta) => {
    const pool = poolRef.current;
    const dt = Number.isFinite(rawDelta) && rawDelta > 0 ? Math.min(rawDelta, 0.05) : 0;
    stepShatterDebrisPoolInPlace(pool, dt);

    const mesh = meshRef.current;
    if (!mesh) return;

    const matrixArr = mesh.instanceMatrix.array as Float32Array;
    const colorArr = mesh.instanceColor
      ? (mesh.instanceColor.array as Float32Array)
      : null;

    const written = writeShatterDebrisMatricesInPlace(pool, matrixArr, colorArr);
    mesh.count = written;
    mesh.visible = written > 0;

    if (written > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    } else if (lastCountRef.current > 0) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    lastCountRef.current = written;
  });

  return (
    <instancedMesh
      ref={meshRef}
      name="mesh_shatter_debris_layer"
      args={[shardGeo, shardMat, MAX_SHATTER_DEBRIS]}
      frustumCulled={false}
      renderOrder={renderOrder}
    />
  );
};

export default MeshShatterDebrisLayer3D;
