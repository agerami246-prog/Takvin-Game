/**
 * Wave 4 — Shared 3D Combat VFX InstancedMesh Layer (`<= 2` Draw Calls, Zero-Allocation)
 *
 * Renders the pure `combatVfxPoolEngine` SoA ring buffer using strictly 2 `InstancedMesh`es:
 * 1) Sparks/Motes (`OctahedronGeometry`) — additive glowing low-poly fragments
 * 2) Shockwave Rings (`RingGeometry`) — expanding ground/radial shockwaves & calm reduced-motion pulses
 *
 * Zero new `pointLight`s, harmonious with `ACESFilmicToneMapping`, zero per-frame allocations,
 * and deterministic `.dispose()` cleanup on unmount.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MAX_COMBAT_VFX_PARTICLES,
  resetCombatVfxPoolInPlace,
  setCombatVfxPoolCapacityInPlace,
  stepCombatVfxPoolInPlace,
  VFX_SHAPE_RING,
  type CombatVfxPool,
  type CombatVfxQualityTier,
  resolveCombatVfxCapacity,
} from '../utils/combatVfxPoolEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';

export interface CombatVfxInstancedLayer3DProps {
  readonly poolRef: React.MutableRefObject<CombatVfxPool>;
  readonly graphicsQuality?: CombatVfxQualityTier;
  readonly thermalPresetId?: ThermalPresetId;
  readonly isAutoLite?: boolean;
  readonly renderOrder?: number;
}

// Pre-allocated scratch math helpers (strictly ZERO GC allocations inside useFrame)
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _color = new THREE.Color();

export const CombatVfxInstancedLayer3D: React.FC<CombatVfxInstancedLayer3DProps> = ({
  poolRef,
  graphicsQuality = 'medium',
  thermalPresetId = 'balanced',
  isAutoLite = false,
  renderOrder = 12,
}) => {
  const sparkMeshRef = useRef<THREE.InstancedMesh>(null);
  const ringMeshRef = useRef<THREE.InstancedMesh>(null);

  const { sparkGeo, sparkMat, ringGeo, ringMat } = useMemo(() => {
    // Low-poly emissive-style additive sparks (8 tris/instance, zero pointLight needed)
    const sGeo = new THREE.OctahedronGeometry(0.14, 0);
    const sMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });

    // Low-poly expanding shockwave / aura ring (40 tris/instance, double-sided for steep cameras)
    const rGeo = new THREE.RingGeometry(0.56, 0.86, 20);
    const rMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: true,
    });

    return {
      sparkGeo: sGeo,
      sparkMat: sMat,
      ringGeo: rGeo,
      ringMat: rMat,
    };
  }, []);

  // Pre-allocate instanceColor buffers once so per-frame updates never reallocate GPU attributes
  useEffect(() => {
    const sparkMesh = sparkMeshRef.current;
    const ringMesh = ringMeshRef.current;
    if (sparkMesh) {
      if (!sparkMesh.instanceColor) {
        sparkMesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(MAX_COMBAT_VFX_PARTICLES * 3),
          3,
        );
      }
      sparkMesh.count = 0;
      sparkMesh.visible = false;
    }
    if (ringMesh) {
      if (!ringMesh.instanceColor) {
        ringMesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(MAX_COMBAT_VFX_PARTICLES * 3),
          3,
        );
      }
      ringMesh.count = 0;
      ringMesh.visible = false;
    }
  }, []);

  // Sync active pool capacity cleanly whenever quality / thermal / Auto-Lite changes
  useEffect(() => {
    const targetCap = resolveCombatVfxCapacity(graphicsQuality, isAutoLite, thermalPresetId);
    setCombatVfxPoolCapacityInPlace(poolRef.current, targetCap);
  }, [poolRef, graphicsQuality, isAutoLite, thermalPresetId]);

  // Deterministic cleanup & GPU disposal on unmount
  useEffect(() => {
    const pool = poolRef.current;
    return () => {
      resetCombatVfxPoolInPlace(pool);
      sparkGeo.dispose();
      sparkMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    };
  }, [poolRef, sparkGeo, sparkMat, ringGeo, ringMat]);

  useFrame((_, rawDelta) => {
    const pool = poolRef.current;
    const dt = Number.isFinite(rawDelta) && rawDelta > 0 ? Math.min(rawDelta, 0.05) : 0;
    stepCombatVfxPoolInPlace(pool, dt);

    const sparkMesh = sparkMeshRef.current;
    const ringMesh = ringMeshRef.current;
    if (!sparkMesh || !ringMesh) return;

    const cap = pool.capacity;
    let sCount = 0;
    let rCount = 0;

    if (pool.activeCount > 0) {
      const active = pool.active;
      const shape = pool.shape;
      const x = pool.x;
      const y = pool.y;
      const z = pool.z;
      const rotX = pool.rotX;
      const rotY = pool.rotY;
      const rotZ = pool.rotZ;
      const curScale = pool.curScale;
      const rArr = pool.r;
      const gArr = pool.g;
      const bArr = pool.b;
      const alpha = pool.alpha;

      for (let i = 0; i < cap; i += 1) {
        if (active[i] !== 1) continue;
        const sc = curScale[i];
        const a = alpha[i];
        if (sc <= 0.002 || a <= 0.005) continue;

        _pos.set(x[i], y[i], z[i]);
        _euler.set(rotX[i], rotY[i], rotZ[i]);
        _quat.setFromEuler(_euler);

        // Emissive radiance modulated by alpha (integrates cleanly with AdditiveBlending + ACESFilmicToneMapping)
        const boost = a * 1.35;
        _color.setRGB(
          rArr[i] * boost,
          gArr[i] * boost,
          bArr[i] * boost,
        );

        if (shape[i] === VFX_SHAPE_RING) {
          _scale.set(sc, sc, 1);
          _mat.compose(_pos, _quat, _scale);
          ringMesh.setMatrixAt(rCount, _mat);
          ringMesh.setColorAt(rCount, _color);
          rCount += 1;
        } else {
          // Slightly elongated shard silhouette reads crisper on small mobile screens
          _scale.set(sc * 0.72, sc * 1.38, sc * 0.72);
          _mat.compose(_pos, _quat, _scale);
          sparkMesh.setMatrixAt(sCount, _mat);
          sparkMesh.setColorAt(sCount, _color);
          sCount += 1;
        }
      }
    }

    sparkMesh.count = sCount;
    sparkMesh.visible = sCount > 0;
    if (sCount > 0) {
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
    }

    ringMesh.count = rCount;
    ringMesh.visible = rCount > 0;
    if (rCount > 0) {
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group name="combat_vfx_instanced_layer">
      <instancedMesh
        ref={sparkMeshRef}
        args={[sparkGeo, sparkMat, MAX_COMBAT_VFX_PARTICLES]}
        frustumCulled={false}
        renderOrder={renderOrder}
      />
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeo, ringMat, MAX_COMBAT_VFX_PARTICLES]}
        frustumCulled={false}
        renderOrder={renderOrder - 1}
      />
    </group>
  );
};

export default CombatVfxInstancedLayer3D;
