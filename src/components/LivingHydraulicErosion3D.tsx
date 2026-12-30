import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import {
  disposeLivingHydraulicErosionResources,
  LivingHydraulicErosionState,
  MAX_LIVING_EROSION_BOULDERS,
  MAX_LIVING_EROSION_PLUMES,
  MAX_LIVING_SEDIMENT_SHOALS,
  stepLivingHydraulicErosion,
  writeLivingErosionBoulderMatrices,
  writeLivingErosionPlumeMatrices,
  writeLivingSedimentShoalMatrices,
} from '../utils/livingHydraulicErosionEngine';

export interface LivingHydraulicErosion3DProps {
  grid: LivingTerrainGrid;
  erosion: LivingHydraulicErosionState;
  flow?: LivingWaterFlowState;
  snow?: LivingSnowAccumulationState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const BOULDER_TINT_PALETTE = [
  '#8d99a1',
  '#7b888f',
  '#9ca5a8',
  '#737e84',
  '#869297',
] as const;

const SHOAL_TINT_PALETTE = [
  '#d7bc8a',
  '#ceb07c',
  '#dfc697',
  '#c5a571',
  '#d3b888',
] as const;

const PLUME_TINT_PALETTE = [
  '#c8b38c',
  '#b5a27d',
  '#d8c6a3',
  '#9eb7b8',
] as const;

function pushColoredTriangle(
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

function appendFacetedRiverStone(
  positions: number[],
  colors: number[],
  offsetX: number,
  offsetZ: number,
  radiusX: number,
  radiusZ: number,
  height: number,
  sides: number,
  angleOffset: number,
  baseCol: readonly [number, number, number],
  shoulderCol: readonly [number, number, number],
  capCol: readonly [number, number, number],
): void {
  const shoulderY = height * 0.62;
  const capX = offsetX + radiusX * 0.08;
  const capZ = offsetZ - radiusZ * 0.06;

  for (let i = 0; i < sides; i += 1) {
    const a0 = angleOffset + (i / sides) * Math.PI * 2;
    const a1 = angleOffset + ((i + 1) / sides) * Math.PI * 2;

    const jitter0 = 0.88 + 0.18 * Math.sin(a0 * 3 + 0.4);
    const jitter1 = 0.88 + 0.18 * Math.sin(a1 * 3 + 0.4);

    const bx0 = offsetX + Math.cos(a0) * radiusX * jitter0;
    const bz0 = offsetZ + Math.sin(a0) * radiusZ * jitter0;
    const bx1 = offsetX + Math.cos(a1) * radiusX * jitter1;
    const bz1 = offsetZ + Math.sin(a1) * radiusZ * jitter1;

    const sx0 = offsetX + Math.cos(a0) * radiusX * 0.72 * jitter0;
    const sz0 = offsetZ + Math.sin(a0) * radiusZ * 0.72 * jitter0;
    const sx1 = offsetX + Math.cos(a1) * radiusX * 0.72 * jitter1;
    const sz1 = offsetZ + Math.sin(a1) * radiusZ * 0.72 * jitter1;

    const sy0 = shoulderY * (0.92 + 0.12 * Math.cos(a0 * 2));
    const sy1 = shoulderY * (0.92 + 0.12 * Math.cos(a1 * 2));

    // Lower damp river-washed rock wall
    pushColoredTriangle(
      positions, colors,
      bx0, 0, bz0, baseCol[0], baseCol[1], baseCol[2],
      sx0, sy0, sz0, shoulderCol[0], shoulderCol[1], shoulderCol[2],
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
      sx0, sy0, sz0, shoulderCol[0], shoulderCol[1], shoulderCol[2],
      sx1, sy1, sz1, shoulderCol[0], shoulderCol[1], shoulderCol[2],
    );

    // Sculpted weathered boulder crown
    pushColoredTriangle(
      positions, colors,
      sx0, sy0, sz0, shoulderCol[0], shoulderCol[1], shoulderCol[2],
      capX, height, capZ, capCol[0], capCol[1], capCol[2],
      sx1, sy1, sz1, shoulderCol[0], shoulderCol[1], shoulderCol[2],
    );
  }
}

/**
 * Builds a composite 3-stone low-poly riverbed boulder & scree cluster pivoted flush at y = 0.
 * Includes a primary angular canyon boulder, a mossy flank cobble, and a smooth river pebble.
 */
export function createRiverBoulderClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  // Primary damp canyon boulder
  appendFacetedRiverStone(
    positions,
    colors,
    0,
    0,
    0.72,
    0.62,
    1.0,
    6,
    0.2,
    [0.32, 0.37, 0.4],
    [0.54, 0.59, 0.61],
    [0.74, 0.78, 0.79],
  );

  // Secondary flanking cobble with subtle moss-tinted shoulder
  appendFacetedRiverStone(
    positions,
    colors,
    0.58,
    0.26,
    0.42,
    0.38,
    0.56,
    5,
    0.9,
    [0.29, 0.35, 0.36],
    [0.45, 0.56, 0.48],
    [0.64, 0.72, 0.65],
  );

  // Tertiary riverbed scree pebble
  appendFacetedRiverStone(
    positions,
    colors,
    -0.5,
    -0.28,
    0.34,
    0.3,
    0.42,
    5,
    1.8,
    [0.34, 0.37, 0.39],
    [0.57, 0.59, 0.57],
    [0.76, 0.75, 0.71],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a composite multi-tier low-poly alluvial sandbar / sediment shoal pivoted flush at y = 0.
 */
export function createAlluvialShoalGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 8;

  const skirtCol: readonly [number, number, number] = [0.62, 0.52, 0.36];
  const shelfCol: readonly [number, number, number] = [0.8, 0.69, 0.48];
  const crestCol: readonly [number, number, number] = [0.92, 0.83, 0.63];

  const crestX = 0.16;
  const crestY = 1.0;
  const crestZ = -0.06;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const rBase0 = 0.96 + 0.16 * Math.cos(a0 * 2 - 0.5);
    const rBase1 = 0.96 + 0.16 * Math.cos(a1 * 2 - 0.5);
    const rMid0 = 0.58 + 0.1 * Math.sin(a0 * 2 + 0.3);
    const rMid1 = 0.58 + 0.1 * Math.sin(a1 * 2 + 0.3);

    const bx0 = Math.cos(a0) * rBase0;
    const bz0 = Math.sin(a0) * rBase0 * 0.78;
    const bx1 = Math.cos(a1) * rBase1;
    const bz1 = Math.sin(a1) * rBase1 * 0.78;

    const mx0 = Math.cos(a0) * rMid0 + 0.08;
    const mz0 = Math.sin(a0) * rMid0 * 0.74 - 0.03;
    const mx1 = Math.cos(a1) * rMid1 + 0.08;
    const mz1 = Math.sin(a1) * rMid1 * 0.74 - 0.03;

    const midY0 = 0.52 + 0.07 * Math.cos(a0 + 0.5);
    const midY1 = 0.52 + 0.07 * Math.cos(a1 + 0.5);

    // Wide alluvial fan apron
    pushColoredTriangle(
      positions, colors,
      bx0, 0, bz0, skirtCol[0], skirtCol[1], skirtCol[2],
      mx0, midY0, mz0, shelfCol[0], shelfCol[1], shelfCol[2],
      bx1, 0, bz1, skirtCol[0], skirtCol[1], skirtCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      bx1, 0, bz1, skirtCol[0], skirtCol[1], skirtCol[2],
      mx0, midY0, mz0, shelfCol[0], shelfCol[1], shelfCol[2],
      mx1, midY1, mz1, shelfCol[0], shelfCol[1], shelfCol[2],
    );

    // Sunlit silt bar crest
    pushColoredTriangle(
      positions, colors,
      mx0, midY0, mz0, shelfCol[0], shelfCol[1], shelfCol[2],
      crestX, crestY, crestZ, crestCol[0], crestCol[1], crestCol[2],
      mx1, midY1, mz1, shelfCol[0], shelfCol[1], shelfCol[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a low-poly faceted silt grain / pebble splash geometry pivoted at y = 0.
 */
export function createErosionSiltMoteGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 5;
  const r = 0.75;
  const midY = 0.48;
  const topY = 0.96;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;

    pushColoredTriangle(
      positions, colors,
      0, topY, 0, 0.94, 0.88, 0.74,
      x0, midY, z0, 0.78, 0.7, 0.55,
      x1, midY, z1, 0.78, 0.7, 0.55,
    );
    pushColoredTriangle(
      positions, colors,
      0, 0, 0, 0.54, 0.49, 0.39,
      x1, midY, z1, 0.78, 0.7, 0.55,
      x0, midY, z0, 0.78, 0.7, 0.55,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingHydraulicErosion3D: React.FC<LivingHydraulicErosion3DProps> = ({
  grid,
  erosion,
  flow,
  snow,
  stepSimulation = false,
  prefersReducedMotion = false,
}) => {
  const boulderMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const shoalMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const plumeMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const boulderGeo = useMemo(() => createRiverBoulderClusterGeometry(), []);
  const shoalGeo = useMemo(() => createAlluvialShoalGeometry(), []);
  const plumeGeo = useMemo(() => createErosionSiltMoteGeometry(), []);

  const boulderMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.08,
        flatShading: true,
      }),
    [],
  );

  const shoalMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.01,
        flatShading: true,
      }),
    [],
  );

  const plumeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.65,
        metalness: 0.02,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
        flatShading: true,
      }),
    [],
  );

  // Seed deterministic per-instance colors once on mount (zero GC in render loop)
  useEffect(() => {
    const tint = new THREE.Color();

    const boulders = boulderMeshRef.current;
    if (boulders) {
      for (let i = 0; i < MAX_LIVING_EROSION_BOULDERS; i += 1) {
        tint.set(BOULDER_TINT_PALETTE[i % BOULDER_TINT_PALETTE.length]);
        boulders.setColorAt(i, tint);
      }
      if (boulders.instanceColor) boulders.instanceColor.needsUpdate = true;
      boulders.count = 0;
    }

    const shoals = shoalMeshRef.current;
    if (shoals) {
      for (let i = 0; i < MAX_LIVING_SEDIMENT_SHOALS; i += 1) {
        tint.set(SHOAL_TINT_PALETTE[i % SHOAL_TINT_PALETTE.length]);
        shoals.setColorAt(i, tint);
      }
      if (shoals.instanceColor) shoals.instanceColor.needsUpdate = true;
      shoals.count = 0;
    }

    const plumes = plumeMeshRef.current;
    if (plumes) {
      for (let i = 0; i < MAX_LIVING_EROSION_PLUMES; i += 1) {
        tint.set(PLUME_TINT_PALETTE[i % PLUME_TINT_PALETTE.length]);
        plumes.setColorAt(i, tint);
      }
      if (plumes.instanceColor) plumes.instanceColor.needsUpdate = true;
      plumes.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingHydraulicErosionResources(
        boulderGeo,
        shoalGeo,
        plumeGeo,
        boulderMat,
        shoalMat,
        plumeMat,
      );
    },
    [boulderGeo, shoalGeo, plumeGeo, boulderMat, shoalMat, plumeMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    snow: snow ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame((_, delta) => {
    if (stepSimulation && flow) {
      stepLivingHydraulicErosion(grid, flow, erosion, delta, stepOptionsRef.current);
    }

    const boulders = boulderMeshRef.current;
    const shoals = shoalMeshRef.current;
    const plumes = plumeMeshRef.current;

    if (!erosion.enabled) {
      if (boulders && boulders.count !== 0) boulders.count = 0;
      if (shoals && shoals.count !== 0) shoals.count = 0;
      if (plumes && plumes.count !== 0) plumes.count = 0;
      return;
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    if (boulders) {
      boulders.count = writeLivingErosionBoulderMatrices(
        grid,
        erosion,
        boulders.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      boulders.instanceMatrix.needsUpdate = true;
    }

    if (shoals) {
      shoals.count = writeLivingSedimentShoalMatrices(
        grid,
        erosion,
        shoals.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      shoals.instanceMatrix.needsUpdate = true;
    }

    if (plumes) {
      plumes.count = writeLivingErosionPlumeMatrices(
        erosion,
        plumes.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      plumes.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="living_hydraulic_erosion_3d">
      <instancedMesh
        ref={boulderMeshRef}
        args={[boulderGeo, boulderMat, MAX_LIVING_EROSION_BOULDERS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={shoalMeshRef}
        args={[shoalGeo, shoalMat, MAX_LIVING_SEDIMENT_SHOALS]}
        frustumCulled={false}
        receiveShadow
      />
      <instancedMesh
        ref={plumeMeshRef}
        args={[plumeGeo, plumeMat, MAX_LIVING_EROSION_PLUMES]}
        frustumCulled={false}
        renderOrder={3}
      />
    </group>
  );
};

export default LivingHydraulicErosion3D;
