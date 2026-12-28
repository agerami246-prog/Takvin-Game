import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import {
  disposeLivingForestGroveResources,
  LivingForestGroveState,
  MAX_LIVING_FOREST_TREES,
  stepLivingForestGrove,
  writeLivingForestBroadleafCanopyMatrices,
  writeLivingForestPineCanopyMatrices,
  writeLivingForestTrunkMatrices,
} from '../utils/livingForestGroveEngine';

export interface LivingForestGrove3DProps {
  grid: LivingTerrainGrid;
  forest: LivingForestGroveState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  waterLevel?: number;
  minTerrainAboveWaterMargin?: number;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  enableShadows?: boolean;
}

const TRUNK_TINT_PALETTE = [
  '#ffffff',
  '#f0dfd2',
  '#e7d6c8',
  '#f6ece2',
] as const;

const BROADLEAF_TINT_PALETTE = [
  '#8be072',
  '#74d168',
  '#a1e87c',
  '#64c46f',
  '#94df82',
] as const;

const PINE_TINT_PALETTE = [
  '#56b884',
  '#47a879',
  '#69c793',
  '#3e9c74',
  '#7ad09d',
] as const;



function appendTriangle(
  positions: number[],
  colors: number[],
  ax: number,
  ay: number,
  az: number,
  ar: number,
  ag: number,
  ab: number,
  bx: number,
  by: number,
  bz: number,
  br: number,
  bg: number,
  bb: number,
  cx: number,
  cy: number,
  cz: number,
  cr: number,
  cg: number,
  cb: number,
): void {
  positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  colors.push(ar, ag, ab, br, bg, bb, cr, cg, cb);
}

/**
 * Appends a tapered hexagonal frustum ring segment with vertical vertex color gradient.
 */
function appendHexFrustum(
  positions: number[],
  colors: number[],
  sides: number,
  yBottom: number,
  rBottom: number,
  yTop: number,
  rTop: number,
  bottomColor: readonly [number, number, number],
  topColor: readonly [number, number, number],
  twist = 0,
  offsetX = 0,
  offsetZ = 0,
  closeCap = false,
): void {
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2 + twist;
    const a1 = ((i + 1) / sides) * Math.PI * 2 + twist;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const b0x = offsetX + c0 * rBottom;
    const b0z = offsetZ + s0 * rBottom;
    const b1x = offsetX + c1 * rBottom;
    const b1z = offsetZ + s1 * rBottom;

    const t0x = offsetX + c0 * rTop;
    const t0z = offsetZ + s0 * rTop;
    const t1x = offsetX + c1 * rTop;
    const t1z = offsetZ + s1 * rTop;

    if (rTop > 0.0005) {
      appendTriangle(
        positions,
        colors,
        b0x, yBottom, b0z, bottomColor[0], bottomColor[1], bottomColor[2],
        b1x, yBottom, b1z, bottomColor[0], bottomColor[1], bottomColor[2],
        t1x, yTop, t1z, topColor[0], topColor[1], topColor[2],
      );
      appendTriangle(
        positions,
        colors,
        b0x, yBottom, b0z, bottomColor[0], bottomColor[1], bottomColor[2],
        t1x, yTop, t1z, topColor[0], topColor[1], topColor[2],
        t0x, yTop, t0z, topColor[0], topColor[1], topColor[2],
      );
      if (closeCap) {
        appendTriangle(
          positions,
          colors,
          offsetX, yTop, offsetZ, topColor[0], topColor[1], topColor[2],
          t0x, yTop, t0z, topColor[0], topColor[1], topColor[2],
          t1x, yTop, t1z, topColor[0], topColor[1], topColor[2],
        );
      }
    } else {
      appendTriangle(
        positions,
        colors,
        b0x, yBottom, b0z, bottomColor[0], bottomColor[1], bottomColor[2],
        b1x, yBottom, b1z, bottomColor[0], bottomColor[1], bottomColor[2],
        offsetX, yTop, offsetZ, topColor[0], topColor[1], topColor[2],
      );
    }
  }
}

/**
 * Appends a faceted low-poly foliage dome cluster (lower flare + crown cap) at an offset.
 */
function appendFoliageCluster(
  positions: number[],
  colors: number[],
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  shadeBoost: number,
): void {
  const sides = 7;
  const lowColor: readonly [number, number, number] = [
    Math.min(1, 0.16 * shadeBoost),
    Math.min(1, 0.42 * shadeBoost),
    Math.min(1, 0.19 * shadeBoost),
  ];
  const midColor: readonly [number, number, number] = [
    Math.min(1, 0.28 * shadeBoost),
    Math.min(1, 0.64 * shadeBoost),
    Math.min(1, 0.26 * shadeBoost),
  ];
  const topColor: readonly [number, number, number] = [
    Math.min(1, 0.52 * shadeBoost),
    Math.min(1, 0.84 * shadeBoost),
    Math.min(1, 0.34 * shadeBoost),
  ];

  const yBottom = cy - ry * 0.45;
  const yMid = cy + ry * 0.08;
  const yShoulder = cy + ry * 0.64;
  const yApex = cy + ry;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const b0x = cx + c0 * rx * 0.52;
    const b0z = cz + s0 * rz * 0.52;
    const b1x = cx + c1 * rx * 0.52;
    const b1z = cz + s1 * rz * 0.52;

    const m0x = cx + c0 * rx;
    const m0z = cz + s0 * rz;
    const m1x = cx + c1 * rx;
    const m1z = cz + s1 * rz;

    const sh0x = cx + c0 * rx * 0.62;
    const sh0z = cz + s0 * rz * 0.62;
    const sh1x = cx + c1 * rx * 0.62;
    const sh1z = cz + s1 * rz * 0.62;

    // Underside belly
    appendTriangle(
      positions, colors,
      cx, yBottom, cz, lowColor[0], lowColor[1], lowColor[2],
      b1x, yBottom + ry * 0.06, b1z, lowColor[0], lowColor[1], lowColor[2],
      b0x, yBottom + ry * 0.06, b0z, lowColor[0], lowColor[1], lowColor[2],
    );
    // Lower skirt to equator
    appendTriangle(
      positions, colors,
      b0x, yBottom + ry * 0.06, b0z, lowColor[0], lowColor[1], lowColor[2],
      b1x, yBottom + ry * 0.06, b1z, lowColor[0], lowColor[1], lowColor[2],
      m1x, yMid, m1z, midColor[0], midColor[1], midColor[2],
    );
    appendTriangle(
      positions, colors,
      b0x, yBottom + ry * 0.06, b0z, lowColor[0], lowColor[1], lowColor[2],
      m1x, yMid, m1z, midColor[0], midColor[1], midColor[2],
      m0x, yMid, m0z, midColor[0], midColor[1], midColor[2],
    );
    // Equator to upper shoulder
    appendTriangle(
      positions, colors,
      m0x, yMid, m0z, midColor[0], midColor[1], midColor[2],
      m1x, yMid, m1z, midColor[0], midColor[1], midColor[2],
      sh1x, yShoulder, sh1z, topColor[0], topColor[1], topColor[2],
    );
    appendTriangle(
      positions, colors,
      m0x, yMid, m0z, midColor[0], midColor[1], midColor[2],
      sh1x, yShoulder, sh1z, topColor[0], topColor[1], topColor[2],
      sh0x, yShoulder, sh0z, topColor[0], topColor[1], topColor[2],
    );
    // Shoulder to sunlit apex
    appendTriangle(
      positions, colors,
      sh0x, yShoulder, sh0z, topColor[0], topColor[1], topColor[2],
      sh1x, yShoulder, sh1z, topColor[0], topColor[1], topColor[2],
      cx, yApex, cz, topColor[0], topColor[1], topColor[2],
    );
  }
}

/**
 * Builds a bottom-pivoted, multi-segment low-poly tree trunk with flared buttress roots,
 * tapered stem, and upper branch fork collar.
 */
export function createLivingTreeTrunkGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const rootBark: readonly [number, number, number] = [0.27, 0.17, 0.11];
  const midBark: readonly [number, number, number] = [0.39, 0.25, 0.16];
  const topBark: readonly [number, number, number] = [0.48, 0.33, 0.21];

  // Segment 1: Flared buttress root base (grounded at y = 0)
  appendHexFrustum(positions, colors, 6, 0, 0.54, 0.24, 0.34, rootBark, midBark, 0, 0, 0, false);
  // Segment 2: Mid tapered trunk with subtle organic twist
  appendHexFrustum(positions, colors, 6, 0.24, 0.34, 0.72, 0.23, midBark, topBark, 0.18, 0.02, -0.01, false);
  // Segment 3: Upper crown collar
  appendHexFrustum(positions, colors, 6, 0.72, 0.23, 1.0, 0.16, topBark, topBark, 0.32, 0.01, 0.01, true);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a bottom-pivoted, 3-lobe clustered low-poly broadleaf foliage canopy
 * with sunlit vertical vertex-color shading.
 */
export function createBroadleafCanopyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  // Primary central canopy crown
  appendFoliageCluster(positions, colors, 0, 0.56, 0, 0.74, 0.64, 0.72, 1.02);
  // Secondary asymmetric sunlit shoulder lobe
  appendFoliageCluster(positions, colors, 0.42, 0.36, 0.22, 0.48, 0.44, 0.46, 1.1);
  // Tertiary counter-balanced low-poly bough cluster
  appendFoliageCluster(positions, colors, -0.38, 0.32, -0.24, 0.44, 0.4, 0.45, 0.94);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a bottom-pivoted, 3-tier stacked low-poly highland cypress/pine evergreen canopy
 * with staggered hexagonal boughs and shaded undersides.
 */
export function createCypressPineCanopyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const deepPine: readonly [number, number, number] = [0.12, 0.34, 0.26];
  const midPine: readonly [number, number, number] = [0.21, 0.52, 0.37];
  const sunlitPine: readonly [number, number, number] = [0.38, 0.74, 0.5];

  // Lower wide bough tier
  appendHexFrustum(positions, colors, 6, 0.0, 0.76, 0.48, 0.24, deepPine, midPine, 0, 0, 0, false);
  // Middle staggered bough tier
  appendHexFrustum(positions, colors, 6, 0.34, 0.6, 0.84, 0.16, deepPine, sunlitPine, Math.PI / 6, 0, 0, false);
  // Upper pointed spire tier
  appendHexFrustum(positions, colors, 6, 0.68, 0.4, 1.28, 0.0, midPine, sunlitPine, Math.PI / 3, 0, 0, false);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export const LivingForestGrove3D: React.FC<LivingForestGrove3DProps> = ({
  grid,
  forest,
  flow,
  moisture,
  waterLevel,
  minTerrainAboveWaterMargin = 0.15,
  stepSimulation = false,
  prefersReducedMotion = false,
  enableShadows = true,
}) => {
  const trunkMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const broadleafMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const pineMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevTrunkCountRef = useRef(0);
  const prevBroadleafCountRef = useRef(0);
  const prevPineCountRef = useRef(0);

  const stepOptionsRef = useRef<{
    waterLevel?: number;
    minTerrainAboveWaterMargin?: number;
  }>({
    waterLevel,
    minTerrainAboveWaterMargin,
  });
  stepOptionsRef.current.waterLevel = waterLevel;
  stepOptionsRef.current.minTerrainAboveWaterMargin = minTerrainAboveWaterMargin;

  const writeOptionsRef = useRef<{
    prefersReducedMotion: boolean;
    flow: LivingWaterFlowState | null;
    waterLevel?: number;
    minTerrainAboveWaterMargin?: number;
  }>({
    prefersReducedMotion,
    flow: flow ?? null,
    waterLevel,
    minTerrainAboveWaterMargin,
  });
  writeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  writeOptionsRef.current.flow = flow ?? null;
  writeOptionsRef.current.waterLevel = waterLevel;
  writeOptionsRef.current.minTerrainAboveWaterMargin = minTerrainAboveWaterMargin;

  const trunkGeometry = useMemo(createLivingTreeTrunkGeometry, []);
  const trunkMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  const broadleafGeometry = useMemo(createBroadleafCanopyGeometry, []);
  const broadleafMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.66,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  const pineGeometry = useMemo(createCypressPineCanopyGeometry, []);
  const pineMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  // Initialize deterministic per-instance color tinting once (zero per-frame allocations)
  useEffect(() => {
    const tint = new THREE.Color();

    const trunkMesh = trunkMeshRef.current;
    if (trunkMesh) {
      for (let i = 0; i < MAX_LIVING_FOREST_TREES; i += 1) {
        tint.set(TRUNK_TINT_PALETTE[i % TRUNK_TINT_PALETTE.length]);
        trunkMesh.setColorAt(i, tint);
      }
      if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;
      trunkMesh.count = 0;
    }

    const broadleafMesh = broadleafMeshRef.current;
    if (broadleafMesh) {
      for (let i = 0; i < MAX_LIVING_FOREST_TREES; i += 1) {
        tint.set(BROADLEAF_TINT_PALETTE[i % BROADLEAF_TINT_PALETTE.length]);
        broadleafMesh.setColorAt(i, tint);
      }
      if (broadleafMesh.instanceColor) broadleafMesh.instanceColor.needsUpdate = true;
      broadleafMesh.count = 0;
    }

    const pineMesh = pineMeshRef.current;
    if (pineMesh) {
      for (let i = 0; i < MAX_LIVING_FOREST_TREES; i += 1) {
        tint.set(PINE_TINT_PALETTE[i % PINE_TINT_PALETTE.length]);
        pineMesh.setColorAt(i, tint);
      }
      if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
      pineMesh.count = 0;
    }
  }, []);

  useEffect(
    () => () => {
      disposeLivingForestGroveResources(
        trunkGeometry,
        trunkMaterial,
        broadleafGeometry,
        broadleafMaterial,
        pineGeometry,
        pineMaterial,
      );
    },
    [
      trunkGeometry,
      trunkMaterial,
      broadleafGeometry,
      broadleafMaterial,
      pineGeometry,
      pineMaterial,
    ],
  );

  useFrame(({ clock }, delta) => {
    if (stepSimulation && flow && moisture) {
      stepLivingForestGrove(grid, flow, moisture, forest, delta, stepOptionsRef.current);
    }

    const elapsedTime = prefersReducedMotion ? 0 : clock.elapsedTime;
    const writeOptions = writeOptionsRef.current;

    const trunkMesh = trunkMeshRef.current;
    if (trunkMesh) {
      const nextTrunkCount = writeLivingForestTrunkMatrices(
        grid,
        forest,
        trunkMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        writeOptions,
      );
      trunkMesh.count = nextTrunkCount;
      if (nextTrunkCount > 0 || prevTrunkCountRef.current > 0) {
        trunkMesh.instanceMatrix.needsUpdate = true;
        prevTrunkCountRef.current = nextTrunkCount;
      }
    }

    const broadleafMesh = broadleafMeshRef.current;
    if (broadleafMesh) {
      const nextBroadleafCount = writeLivingForestBroadleafCanopyMatrices(
        grid,
        forest,
        broadleafMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        writeOptions,
      );
      broadleafMesh.count = nextBroadleafCount;
      if (nextBroadleafCount > 0 || prevBroadleafCountRef.current > 0) {
        broadleafMesh.instanceMatrix.needsUpdate = true;
        prevBroadleafCountRef.current = nextBroadleafCount;
      }
    }

    const pineMesh = pineMeshRef.current;
    if (pineMesh) {
      const nextPineCount = writeLivingForestPineCanopyMatrices(
        grid,
        forest,
        pineMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        writeOptions,
      );
      pineMesh.count = nextPineCount;
      if (nextPineCount > 0 || prevPineCountRef.current > 0) {
        pineMesh.instanceMatrix.needsUpdate = true;
        prevPineCountRef.current = nextPineCount;
      }
    }
  });

  return (
    <group name="living_forest_grove_3d">
      <instancedMesh
        ref={trunkMeshRef}
        args={[trunkGeometry, trunkMaterial, MAX_LIVING_FOREST_TREES]}
        frustumCulled={false}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
      />
      <instancedMesh
        ref={broadleafMeshRef}
        args={[broadleafGeometry, broadleafMaterial, MAX_LIVING_FOREST_TREES]}
        frustumCulled={false}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
      />
      <instancedMesh
        ref={pineMeshRef}
        args={[pineGeometry, pineMaterial, MAX_LIVING_FOREST_TREES]}
        frustumCulled={false}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
      />
    </group>
  );
};

export default LivingForestGrove3D;
