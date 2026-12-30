import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSpringPlacementState } from '../utils/livingSpringPlacementEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  createRewardTransformScratch,
  evaluateHealthyWaterReward,
  MAX_REWARD_BOATS,
  MAX_REWARD_SIMURGHS,
  syncWaterRewardAnchorsInPlace,
  writeBoatRewardMatricesInPlace,
  writeSimurghRewardMatricesInPlace,
  type FloodSeverity,
} from '../utils/livingWaterHazardAndRewardEngine';

export interface LivingWaterRewards3DProps {
  grid: LivingTerrainGrid;
  flow: LivingWaterFlowState;
  placementState?: LivingSpringPlacementState | null;
  isHellMode: boolean;
  isDeepLavaWarning?: boolean;
  floodSeverity: FloodSeverity;
  hazardStateRef?: React.MutableRefObject<{
    isDeepLavaWarning: boolean;
    floodSeverity: FloodSeverity;
  }>;
  thermalPresetId?: ThermalPresetId;
  graphicsQuality?: GraphicsQuality;
  prefersReducedMotion?: boolean;
}

interface ColoredPartSpec {
  readonly geo: THREE.BufferGeometry;
  readonly colorHex: string;
}

/**
 * Lightweight, dependency-free merger for indexed/non-indexed Low-Poly BufferGeometries
 * with baked vertex colors so each reward species renders in a single InstancedMesh Draw Call.
 */
function mergeColoredParts(parts: readonly ColoredPartSpec[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  let totalVertices = 0;

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    const nonIndexed = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (!nonIndexed.getAttribute('normal')) {
      nonIndexed.computeVertexNormals();
    }
    const pos = nonIndexed.getAttribute('position') as THREE.BufferAttribute;
    totalVertices += pos.count;
    prepared.push(nonIndexed);
    part.geo.dispose();
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);
  const color = new THREE.Color();

  let vertexOffset = 0;
  for (let i = 0; i < prepared.length; i += 1) {
    const geo = prepared[i];
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
    color.set(parts[i].colorHex);

    const floatOffset = vertexOffset * 3;
    positions.set(posAttr.array as Float32Array, floatOffset);
    normals.set(normAttr.array as Float32Array, floatOffset);

    for (let v = 0; v < posAttr.count; v += 1) {
      const cIdx = floatOffset + v * 3;
      colors[cIdx] = color.r;
      colors[cIdx + 1] = color.g;
      colors[cIdx + 2] = color.b;
    }

    vertexOffset += posAttr.count;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Low-Poly sailing boat geometry (bottom-center pivoted on the water surface, facing +X).
 */
function buildBoatGeometry(): THREE.BufferGeometry {
  const hull = new THREE.BoxGeometry(0.95, 0.2, 0.42);
  hull.translate(0, 0.08, 0);

  const bow = new THREE.ConeGeometry(0.28, 0.42, 4);
  bow.rotateZ(-Math.PI / 2);
  bow.rotateY(Math.PI / 4);
  bow.scale(1, 0.55, 0.78);
  bow.translate(0.64, 0.1, 0);

  const deck = new THREE.BoxGeometry(0.56, 0.14, 0.34);
  deck.translate(-0.14, 0.22, 0);

  const mast = new THREE.CylinderGeometry(0.025, 0.032, 0.88, 5);
  mast.translate(0.08, 0.62, 0);

  const mainSail = new THREE.ConeGeometry(0.32, 0.68, 3);
  mainSail.scale(0.18, 1, 1.05);
  mainSail.rotateY(Math.PI * 0.5);
  mainSail.translate(0.12, 0.72, 0);

  const flag = new THREE.BoxGeometry(0.22, 0.09, 0.025);
  flag.translate(-0.02, 1.04, 0);

  return mergeColoredParts([
    { geo: hull, colorHex: '#6b4226' },
    { geo: bow, colorHex: '#7d4f2d' },
    { geo: deck, colorHex: '#9a6b3e' },
    { geo: mast, colorHex: '#4f2f19' },
    { geo: mainSail, colorHex: '#f8fafc' },
    { geo: flag, colorHex: '#f59e0b' },
  ]);
}

/**
 * Low-Poly mythic Simurgh / sky-guardian geometry (wings spread, facing +X).
 */
function buildSimurghGeometry(): THREE.BufferGeometry {
  const body = new THREE.ConeGeometry(0.22, 1.05, 5);
  body.rotateZ(-Math.PI / 2);
  body.scale(1, 0.72, 0.76);

  const head = new THREE.OctahedronGeometry(0.16, 0);
  head.translate(0.56, 0.09, 0);

  const crest = new THREE.ConeGeometry(0.07, 0.3, 4);
  crest.rotateZ(0.45);
  crest.translate(0.54, 0.28, 0);

  const leftWing = new THREE.BoxGeometry(0.48, 0.045, 1.18);
  leftWing.rotateY(-0.22);
  leftWing.rotateX(0.12);
  leftWing.translate(0.04, 0.08, 0.58);

  const rightWing = new THREE.BoxGeometry(0.48, 0.045, 1.18);
  rightWing.rotateY(0.22);
  rightWing.rotateX(-0.12);
  rightWing.translate(0.04, 0.08, -0.58);

  const leftTip = new THREE.ConeGeometry(0.18, 0.52, 4);
  leftTip.rotateX(Math.PI / 2);
  leftTip.scale(0.65, 0.22, 1);
  leftTip.translate(-0.12, 0.14, 1.24);

  const rightTip = new THREE.ConeGeometry(0.18, 0.52, 4);
  rightTip.rotateX(-Math.PI / 2);
  rightTip.scale(0.65, 0.22, 1);
  rightTip.translate(-0.12, 0.14, -1.24);

  const tail = new THREE.ConeGeometry(0.2, 0.92, 4);
  tail.rotateZ(Math.PI / 2);
  tail.scale(1, 0.22, 0.85);
  tail.translate(-0.84, 0.04, 0);

  return mergeColoredParts([
    { geo: body, colorHex: '#0ea5a4' },
    { geo: head, colorHex: '#fbbf24' },
    { geo: crest, colorHex: '#f59e0b' },
    { geo: leftWing, colorHex: '#0891b2' },
    { geo: rightWing, colorHex: '#0891b2' },
    { geo: leftTip, colorHex: '#f59e0b' },
    { geo: rightTip, colorHex: '#f59e0b' },
    { geo: tail, colorHex: '#d97706' },
  ]);
}

export const LivingWaterRewards3D: React.FC<LivingWaterRewards3DProps> = ({
  grid,
  flow,
  placementState = null,
  isHellMode,
  isDeepLavaWarning = false,
  floodSeverity,
  hazardStateRef,
  thermalPresetId = 'balanced',
  graphicsQuality = 'high',
  prefersReducedMotion = false,
}) => {
  const boatMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const simurghMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const scratchRef = useRef(createRewardTransformScratch());
  const lastAnchorSyncSecRef = useRef<number>(-999);
  const lastSpringCountRef = useRef<number>(-1);
  const lastFlagSignatureRef = useRef<string>('');

  const resources = useMemo(() => {
    const boatGeo = buildBoatGeometry();
    const simurghGeo = buildSimurghGeometry();
    const boatMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.62,
      metalness: 0.08,
    });
    const simurghMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.36,
      metalness: 0.25,
      emissive: new THREE.Color('#0e4f5c'),
      emissiveIntensity: 0.28,
    });
    return { boatGeo, simurghGeo, boatMat, simurghMat };
  }, []);

  useEffect(() => () => {
    resources.boatGeo.dispose();
    resources.simurghGeo.dispose();
    resources.boatMat.dispose();
    resources.simurghMat.dispose();
  }, [resources]);

  useFrame(({ clock }) => {
    const boatMesh = boatMeshRef.current;
    const simurghMesh = simurghMeshRef.current;
    if (!boatMesh || !simurghMesh) return;

    const elapsed = clock.elapsedTime;
    const springCount = placementState?.springs?.length ?? 0;
    const effectiveDeepLava = hazardStateRef?.current.isDeepLavaWarning ?? isDeepLavaWarning;
    const effectiveFloodSeverity = hazardStateRef?.current.floodSeverity ?? floodSeverity;
    const flagSig = `${isHellMode ? 1 : 0}_${effectiveDeepLava ? 1 : 0}_${effectiveFloodSeverity}_${thermalPresetId}_${graphicsQuality}_${prefersReducedMotion ? 1 : 0}`;
    const shouldResyncAnchors =
      elapsed - lastAnchorSyncSecRef.current >= 0.6 ||
      lastSpringCountRef.current !== springCount ||
      lastFlagSignatureRef.current !== flagSig;

    const scratch = scratchRef.current;

    if (shouldResyncAnchors) {
      lastAnchorSyncSecRef.current = elapsed;
      lastSpringCountRef.current = springCount;
      lastFlagSignatureRef.current = flagSig;

      const evaluation = evaluateHealthyWaterReward({
        grid,
        flow,
        placementState,
        isHellMode,
        isDeepLavaWarning: effectiveDeepLava,
        floodSeverity: effectiveFloodSeverity,
        thermalPresetId,
        graphicsQuality,
        prefersReducedMotion,
      });

      if (evaluation.active) {
        syncWaterRewardAnchorsInPlace(scratch, grid, flow, evaluation);
      } else {
        scratch.boatCount = 0;
        scratch.simurghCount = 0;
      }
    }

    if (scratch.boatCount > 0) {
      const matArr = boatMesh.instanceMatrix.array as Float32Array;
      const activeBoats = writeBoatRewardMatricesInPlace(scratch, matArr, elapsed, prefersReducedMotion);
      boatMesh.count = activeBoats;
      boatMesh.visible = activeBoats > 0;
      if (activeBoats > 0) {
        boatMesh.instanceMatrix.needsUpdate = true;
      }
    } else if (boatMesh.visible) {
      boatMesh.count = 0;
      boatMesh.visible = false;
    }

    if (scratch.simurghCount > 0) {
      const matArr = simurghMesh.instanceMatrix.array as Float32Array;
      const activeSimurghs = writeSimurghRewardMatricesInPlace(scratch, matArr, elapsed, prefersReducedMotion);
      simurghMesh.count = activeSimurghs;
      simurghMesh.visible = activeSimurghs > 0;
      if (activeSimurghs > 0) {
        simurghMesh.instanceMatrix.needsUpdate = true;
      }
    } else if (simurghMesh.visible) {
      simurghMesh.count = 0;
      simurghMesh.visible = false;
    }
  });

  return (
    <group name="living_water_rewards_3d">
      <instancedMesh
        ref={boatMeshRef}
        args={[resources.boatGeo, resources.boatMat, MAX_REWARD_BOATS]}
        visible={false}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={simurghMeshRef}
        args={[resources.simurghGeo, resources.simurghMat, MAX_REWARD_SIMURGHS]}
        visible={false}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={5}
      />
    </group>
  );
};

export default LivingWaterRewards3D;
