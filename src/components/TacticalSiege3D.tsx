/**
 * @file TacticalSiege3D.tsx
 * @description Roadmap 5 — Wave 3, Phase 11 (Global Phase 191/200):
 * Standalone 3D Tactical Siege battlefield powered by @react-three/fiber.
 * Renders city walls, gates, archer towers, central plaza, up to 500 units via 2 InstancedMeshes,
 * and pooled VFX via 1 InstancedMesh — strictly Zero-Allocation in useFrame with deterministic dispose().
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  buildMergedSiegeFortificationGeometries,
  buildMergedSiegeWarriorGeometry,
  getCachedBattlefieldTextures,
} from '../utils/battlefieldRealismEngine';
import {
  SIEGE_TILE_CENTRAL_PLAZA,
  SIEGE_TILE_FLANK_GATE,
  SIEGE_TILE_HIGH_GROUND,
  SIEGE_TILE_MAIN_GATE,
  SIEGE_TILE_TOWER,
  SIEGE_TILE_WALL,
  type TacticalSiegeMapGrid,
} from '../utils/tacticalSiege/tacticalSiegeMapEngine';
import {
  stepCrowdZeroAlloc,
  type TacticalFlowFieldContext,
} from '../utils/tacticalSiege/tacticalFlowFieldEngine';
import {
  createInstancedArmyMatrixBuffers,
  writeInstancedArmyMatricesZeroAlloc,
  type SiegeThermalProfileId,
} from '../utils/tacticalSiege/instancedArmyBattleRenderer';
import {
  stepTacticalVfxPoolZeroAlloc,
  type TacticalVfxPool,
} from '../utils/tacticalSiege/tacticalVfxPoolEngine';
import {
  stepTacticalCameraRigZeroAlloc,
  type TacticalCameraRigState,
} from '../utils/tacticalSiege/tacticalCameraRigEngine';

export interface TacticalSiege3DProps {
  readonly map: TacticalSiegeMapGrid;
  readonly crowd: TacticalFlowFieldContext;
  readonly vfxPool: TacticalVfxPool;
  readonly cameraRig: TacticalCameraRigState;
  readonly isPaused: boolean;
  readonly gateBreached: boolean;
  readonly thermalProfile: SiegeThermalProfileId;
  readonly prefersReducedMotion?: boolean;
}

const SCRATCH_CAM_POS = new Float32Array(3);
const SCRATCH_MATRIX = new THREE.Matrix4();
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_QUAT = new THREE.Quaternion();
const SCRATCH_SCALE = new THREE.Vector3();

interface SiegeSceneInnerProps {
  readonly map: TacticalSiegeMapGrid;
  readonly crowd: TacticalFlowFieldContext;
  readonly vfxPool: TacticalVfxPool;
  readonly cameraRig: TacticalCameraRigState;
  readonly isPaused: boolean;
  readonly gateBreached: boolean;
  readonly prefersReducedMotion: boolean;
}

const SiegeSceneInner: React.FC<SiegeSceneInnerProps> = ({
  map,
  crowd,
  vfxPool,
  cameraRig,
  isPaused,
  gateBreached,
  prefersReducedMotion,
}) => {
  const { camera } = useThree();
  const attackerMeshRef = useRef<THREE.InstancedMesh>(null);
  const defenderMeshRef = useRef<THREE.InstancedMesh>(null);
  const vfxMeshRef = useRef<THREE.InstancedMesh>(null);
  const wallsMeshRef = useRef<THREE.InstancedMesh>(null);
  const towersMeshRef = useRef<THREE.InstancedMesh>(null);
  const highGroundMeshRef = useRef<THREE.InstancedMesh>(null);
  const elapsedRef = useRef<number>(0);

  const matrixBuffers = useMemo(() => createInstancedArmyMatrixBuffers(500), []);

  // Shared geometries & materials with deterministic cleanup on unmount
  const resources = useMemo(() => {
    const unitGeo = buildMergedSiegeWarriorGeometry();
    const vfxGeo = new THREE.OctahedronGeometry(0.26, 0);
    const { wallGeo, towerGeo } = buildMergedSiegeFortificationGeometries(map.cellSize);
    const highGroundGeo = new THREE.BoxGeometry(map.cellSize * 0.98, 0.55, map.cellSize * 0.98);
    const groundGeo = new THREE.PlaneGeometry(map.width * map.cellSize, map.height * map.cellSize);
    const pbr = getCachedBattlefieldTextures('grassland');

    const attackerMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.48,
      metalness: 0.35,
    });
    const defenderMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.52,
      metalness: 0.3,
    });
    const vfxMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.88, metalness: 0.08 });
    const towerMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.82, metalness: 0.12 });
    const highGroundMat = new THREE.MeshStandardMaterial({ color: '#5c5346', roughness: 0.94 });
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#9a947c',
      map: pbr?.map ?? null,
      bumpMap: pbr?.bumpMap ?? null,
      bumpScale: 0.08,
      roughness: 0.94,
    });
    const gateMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.7,
      metalness: 0.3,
    });
    const plazaMat = new THREE.MeshStandardMaterial({
      color: '#0f766e',
      roughness: 0.6,
      emissive: '#0d9488',
      emissiveIntensity: 0.25,
    });

    return {
      unitGeo,
      vfxGeo,
      wallGeo,
      towerGeo,
      highGroundGeo,
      groundGeo,
      attackerMat,
      defenderMat,
      vfxMat,
      wallMat,
      towerMat,
      highGroundMat,
      groundMat,
      gateMat,
      plazaMat,
    };
  }, [map.cellSize, map.width, map.height]);

  useEffect(() => {
    return () => {
      resources.unitGeo.dispose();
      resources.vfxGeo.dispose();
      resources.wallGeo.dispose();
      resources.towerGeo.dispose();
      resources.highGroundGeo.dispose();
      resources.groundGeo.dispose();
      resources.attackerMat.dispose();
      resources.defenderMat.dispose();
      resources.vfxMat.dispose();
      resources.wallMat.dispose();
      resources.towerMat.dispose();
      resources.highGroundMat.dispose();
      resources.groundMat.dispose();
      resources.gateMat.dispose();
      resources.plazaMat.dispose();
    };
  }, [resources]);

  // Extract static wall/tower/plaza coordinates once per map
  const staticLayout = useMemo(() => {
    const walls: Array<[number, number, number]> = [];
    const towers: Array<[number, number, number]> = [];
    const highGrounds: Array<[number, number, number]> = [];
    let gatePos: [number, number, number] = [32, 1.5, 44];
    let plazaPos: [number, number, number] = [32, 0.15, 28];

    for (let z = 0; z < map.height; z++) {
      for (let x = 0; x < map.width; x++) {
        const tile = map.tiles[z * map.width + x];
        const wx = (x + 0.5) * map.cellSize;
        const wz = (z + 0.5) * map.cellSize;
        if (tile === SIEGE_TILE_WALL || tile === SIEGE_TILE_FLANK_GATE) {
          walls.push([wx, 1.45, wz]);
        } else if (tile === SIEGE_TILE_TOWER) {
          towers.push([wx, 2.45, wz]);
        } else if (tile === SIEGE_TILE_MAIN_GATE) {
          gatePos = [wx, 1.5, wz];
        } else if (tile === SIEGE_TILE_CENTRAL_PLAZA) {
          plazaPos = [wx, 0.15, wz];
        } else if (tile === SIEGE_TILE_HIGH_GROUND) {
          highGrounds.push([wx, 0.27, wz]);
        }
      }
    }
    return { walls, towers, highGrounds, gatePos, plazaPos };
  }, [map]);

  // Populate static InstancedMeshes once
  useEffect(() => {
    const wm = wallsMeshRef.current;
    if (wm) {
      for (let i = 0; i < staticLayout.walls.length; i++) {
        const [x, y, z] = staticLayout.walls[i];
        SCRATCH_POS.set(x, y, z);
        SCRATCH_QUAT.identity();
        SCRATCH_SCALE.set(1, 1, 1);
        SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
        wm.setMatrixAt(i, SCRATCH_MATRIX);
      }
      wm.count = staticLayout.walls.length;
      wm.instanceMatrix.needsUpdate = true;
    }

    const tm = towersMeshRef.current;
    if (tm) {
      for (let i = 0; i < staticLayout.towers.length; i++) {
        const [x, y, z] = staticLayout.towers[i];
        SCRATCH_POS.set(x, y, z);
        SCRATCH_QUAT.identity();
        SCRATCH_SCALE.set(1, 1, 1);
        SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
        tm.setMatrixAt(i, SCRATCH_MATRIX);
      }
      tm.count = staticLayout.towers.length;
      tm.instanceMatrix.needsUpdate = true;
    }
    const hg = highGroundMeshRef.current;
    if (hg) {
      for (let i = 0; i < staticLayout.highGrounds.length; i++) {
        const [x, y, z] = staticLayout.highGrounds[i];
        SCRATCH_POS.set(x, y, z);
        SCRATCH_QUAT.identity();
        SCRATCH_SCALE.set(1, 1, 1);
        SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
        hg.setMatrixAt(i, SCRATCH_MATRIX);
      }
      hg.count = staticLayout.highGrounds.length;
      hg.instanceMatrix.needsUpdate = true;
    }
  }, [staticLayout]);

  useFrame((_, delta) => {
    const clampedDt = Math.min(0.05, Math.max(0.001, delta));

    // Update free tactical camera smoothly
    stepTacticalCameraRigZeroAlloc(cameraRig, clampedDt, prefersReducedMotion, SCRATCH_CAM_POS);
    camera.position.set(SCRATCH_CAM_POS[0], SCRATCH_CAM_POS[1], SCRATCH_CAM_POS[2]);
    camera.lookAt(cameraRig.focusX, 0.8, cameraRig.focusZ);

    if (!isPaused) {
      elapsedRef.current += clampedDt;
      stepCrowdZeroAlloc(crowd, map, clampedDt);
      stepTacticalVfxPoolZeroAlloc(vfxPool, clampedDt);
    }

    // Write 500-unit InstancedMesh matrices directly (Zero-Allocation)
    const counts = writeInstancedArmyMatricesZeroAlloc(
      crowd,
      matrixBuffers,
      elapsedRef.current,
      prefersReducedMotion,
    );

    const attMesh = attackerMeshRef.current;
    if (attMesh) {
      const targetArr = attMesh.instanceMatrix.array as Float32Array;
      const len = counts.attackers * 16;
      for (let i = 0; i < len; i++) {
        targetArr[i] = matrixBuffers.attackerMatrices[i];
      }
      attMesh.count = counts.attackers;
      attMesh.instanceMatrix.needsUpdate = true;
    }

    const defMesh = defenderMeshRef.current;
    if (defMesh) {
      const targetArr = defMesh.instanceMatrix.array as Float32Array;
      const len = counts.defenders * 16;
      for (let i = 0; i < len; i++) {
        targetArr[i] = matrixBuffers.defenderMatrices[i];
      }
      defMesh.count = counts.defenders;
      defMesh.instanceMatrix.needsUpdate = true;
    }

    // Update pooled VFX InstancedMesh
    const vfxMesh = vfxMeshRef.current;
    if (vfxMesh) {
      let visibleVfx = 0;
      for (let i = 0; i < vfxPool.activeCap; i++) {
        if (vfxPool.active[i] === 0) continue;
        SCRATCH_POS.set(vfxPool.posX[i], vfxPool.posY[i], vfxPool.posZ[i]);
        SCRATCH_QUAT.identity();
        SCRATCH_SCALE.set(1, 1, 1);
        SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
        vfxMesh.setMatrixAt(visibleVfx, SCRATCH_MATRIX);
        visibleVfx += 1;
      }
      vfxMesh.count = visibleVfx;
      vfxMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const worldHalf = (map.width * map.cellSize) * 0.5;

  return (
    <>
      <fog attach="fog" args={['#1b2333', 38, 120]} />
      <hemisphereLight args={['#cbd5e1', '#292524', 0.78]} />
      <directionalLight position={[40, 55, 35]} intensity={1.55} color="#fef3c7" />

      {/* Battlefield ground */}
      <mesh
        geometry={resources.groundGeo}
        material={resources.groundMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[worldHalf, 0, worldHalf]}
      />

      {/* Central Citadel Plaza */}
      <mesh position={staticLayout.plazaPos} material={resources.plazaMat}>
        <boxGeometry args={[6.5, 0.3, 6.5]} />
      </mesh>

      {/* Main Gate (renders breached timber/stone rubble mound when destroyed) */}
      {!gateBreached ? (
        <mesh position={staticLayout.gatePos} material={resources.gateMat}>
          <boxGeometry args={[5.8, 3.0, 1.8]} />
        </mesh>
      ) : (
        <group position={[staticLayout.gatePos[0], 0.25, staticLayout.gatePos[2]]}>
          <mesh rotation={[0, 0.25, 0.12]} material={resources.wallMat}>
            <dodecahedronGeometry args={[1.45, 0]} />
          </mesh>
          <mesh position={[1.8, -0.05, 0.4]} rotation={[0.18, -0.4, 0.22]} material={resources.gateMat}>
            <boxGeometry args={[2.1, 0.35, 0.6]} />
          </mesh>
        </group>
      )}

      {/* Stepped High-Ground Tactical Terraces */}
      {staticLayout.highGrounds.length > 0 && (
        <instancedMesh
          ref={highGroundMeshRef}
          args={[resources.highGroundGeo, resources.highGroundMat, Math.max(1, staticLayout.highGrounds.length)]}
          frustumCulled={false}
        />
      )}

      {/* Instanced Walls */}
      <instancedMesh
        ref={wallsMeshRef}
        args={[resources.wallGeo, resources.wallMat, Math.max(1, staticLayout.walls.length)]}
        frustumCulled={false}
      />

      {/* Instanced Archer Towers */}
      <instancedMesh
        ref={towersMeshRef}
        args={[resources.towerGeo, resources.towerMat, Math.max(1, staticLayout.towers.length)]}
        frustumCulled={false}
      />

      {/* 500-Unit Instanced Attackers & Defenders */}
      <instancedMesh
        ref={attackerMeshRef}
        args={[resources.unitGeo, resources.attackerMat, 500]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={defenderMeshRef}
        args={[resources.unitGeo, resources.defenderMat, 500]}
        frustumCulled={false}
      />

      {/* Pooled VFX InstancedMesh */}
      <instancedMesh
        ref={vfxMeshRef}
        args={[resources.vfxGeo, resources.vfxMat, vfxPool.capacity]}
        frustumCulled={false}
      />
    </>
  );
};

export const TacticalSiege3D: React.FC<TacticalSiege3DProps> = ({
  map,
  crowd,
  vfxPool,
  cameraRig,
  isPaused,
  gateBreached,
  thermalProfile,
  prefersReducedMotion = false,
}) => {
  const dpr: [number, number] = thermalProfile === 'ultra_cool' ? [1, 1] : [1, 1.5];

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-950">
      <Canvas
        dpr={dpr}
        camera={{ fov: 48, near: 0.5, far: 220, position: [32, 32, 68] }}
        gl={{ antialias: thermalProfile !== 'ultra_cool', powerPreference: 'low-power' }}
      >
        <color attach="background" args={['#0b1120']} />
        <SiegeSceneInner
          map={map}
          crowd={crowd}
          vfxPool={vfxPool}
          cameraRig={cameraRig}
          isPaused={isPaused}
          gateBreached={gateBreached}
          prefersReducedMotion={prefersReducedMotion}
        />
      </Canvas>
    </div>
  );
};

export default TacticalSiege3D;
