import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import {
  disposeLivingSnowAccumulationResources,
  LivingSnowAccumulationState,
  MAX_LIVING_FROST_CRYSTALS,
  MAX_LIVING_SNOWDRIFTS,
  stepLivingSnowAccumulation,
  writeLivingFrostCrystalMatrices,
  writeLivingSnowdriftMatrices,
} from '../utils/livingSnowAccumulationEngine';

export interface LivingSnowAccumulation3DProps {
  grid: LivingTerrainGrid;
  snow: LivingSnowAccumulationState;
  atmosphere?: LivingAtmosphereState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  enableShadows?: boolean;
  snowMultiplier?: number;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const SNOWDRIFT_TINT_PALETTE = [
  '#f6fbff',
  '#eaf4fc',
  '#f2f8ff',
  '#e3effa',
  '#fafdff',
] as const;

const FROST_CRYSTAL_TINT_PALETTE = [
  '#bae6fd',
  '#d8f3ff',
  '#7dd3fc',
  '#e0f2fe',
  '#a5f3fc',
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

/**
 * Builds a composite low-poly wind-carved snowdrift mound pivoted flush at y = 0.
 * Features an organic asymmetrical skirt ring, mid-pillow tier, and faceted crest.
 */
export function createSnowdriftMoundGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 7;

  const baseColor: readonly [number, number, number] = [0.76, 0.86, 0.94];
  const midColor: readonly [number, number, number] = [0.91, 0.95, 0.99];
  const peakColor: readonly [number, number, number] = [0.99, 1.0, 1.0];

  const peakX = 0.14;
  const peakY = 1.0;
  const peakZ = -0.08;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const rBase0 = 0.92 + 0.14 * Math.sin(a0 * 2 + 0.6);
    const rBase1 = 0.92 + 0.14 * Math.sin(a1 * 2 + 0.6);
    const rMid0 = 0.56 + 0.08 * Math.cos(a0 * 2 - 0.4);
    const rMid1 = 0.56 + 0.08 * Math.cos(a1 * 2 - 0.4);

    const bx0 = Math.cos(a0) * rBase0;
    const bz0 = Math.sin(a0) * rBase0;
    const bx1 = Math.cos(a1) * rBase1;
    const bz1 = Math.sin(a1) * rBase1;

    const mx0 = Math.cos(a0) * rMid0 + 0.06;
    const mz0 = Math.sin(a0) * rMid0 - 0.04;
    const mx1 = Math.cos(a1) * rMid1 + 0.06;
    const mz1 = Math.sin(a1) * rMid1 - 0.04;

    const midY0 = 0.54 + 0.06 * Math.sin(a0 + 0.8);
    const midY1 = 0.54 + 0.06 * Math.sin(a1 + 0.8);

    // Lower wind-drift skirt (2 triangles per side)
    pushColoredTriangle(
      positions, colors,
      bx0, 0, bz0, baseColor[0], baseColor[1], baseColor[2],
      mx0, midY0, mz0, midColor[0], midColor[1], midColor[2],
      bx1, 0, bz1, baseColor[0], baseColor[1], baseColor[2],
    );
    pushColoredTriangle(
      positions, colors,
      bx1, 0, bz1, baseColor[0], baseColor[1], baseColor[2],
      mx0, midY0, mz0, midColor[0], midColor[1], midColor[2],
      mx1, midY1, mz1, midColor[0], midColor[1], midColor[2],
    );

    // Upper sculpted crest facet
    pushColoredTriangle(
      positions, colors,
      mx0, midY0, mz0, midColor[0], midColor[1], midColor[2],
      peakX, peakY, peakZ, peakColor[0], peakColor[1], peakColor[2],
      mx1, midY1, mz1, midColor[0], midColor[1], midColor[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function appendFrostSpire(
  positions: number[],
  colors: number[],
  offsetX: number,
  offsetZ: number,
  radius: number,
  height: number,
  tiltX: number,
  tiltZ: number,
): void {
  const sides = 5;
  const baseCol: readonly [number, number, number] = [0.46, 0.78, 0.94];
  const shoulderCol: readonly [number, number, number] = [0.78, 0.94, 1.0];
  const tipCol: readonly [number, number, number] = [0.98, 1.0, 1.0];

  const shoulderY = height * 0.68;
  const shoulderShiftX = tiltX * 0.65;
  const shoulderShiftZ = tiltZ * 0.65;
  const tipX = offsetX + tiltX;
  const tipZ = offsetZ + tiltZ;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const bx0 = offsetX + Math.cos(a0) * radius;
    const bz0 = offsetZ + Math.sin(a0) * radius;
    const bx1 = offsetX + Math.cos(a1) * radius;
    const bz1 = offsetZ + Math.sin(a1) * radius;

    const sx0 = offsetX + shoulderShiftX + Math.cos(a0) * radius * 0.64;
    const sz0 = offsetZ + shoulderShiftZ + Math.sin(a0) * radius * 0.64;
    const sx1 = offsetX + shoulderShiftX + Math.cos(a1) * radius * 0.64;
    const sz1 = offsetZ + shoulderShiftZ + Math.sin(a1) * radius * 0.64;

    // Prism shaft
    pushColoredTriangle(
      positions, colors,
      bx0, 0, bz0, baseCol[0], baseCol[1], baseCol[2],
      sx0, shoulderY, sz0, shoulderCol[0], shoulderCol[1], shoulderCol[2],
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
      sx0, shoulderY, sz0, shoulderCol[0], shoulderCol[1], shoulderCol[2],
      sx1, shoulderY, sz1, shoulderCol[0], shoulderCol[1], shoulderCol[2],
    );

    // Tapered crystal crown tip
    pushColoredTriangle(
      positions, colors,
      sx0, shoulderY, sz0, shoulderCol[0], shoulderCol[1], shoulderCol[2],
      tipX, height, tipZ, tipCol[0], tipCol[1], tipCol[2],
      sx1, shoulderY, sz1, shoulderCol[0], shoulderCol[1], shoulderCol[2],
    );
  }
}

/**
 * Builds a composite 3-shard low-poly crystalline frost spire cluster pivoted at y = 0.
 */
export function createFrostCrystalGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  // Primary tall central glacial crystal spire
  appendFrostSpire(positions, colors, 0, 0, 0.34, 1.35, 0.04, -0.03);
  // Secondary flanking tilted ice needle (right-front)
  appendFrostSpire(positions, colors, 0.28, 0.14, 0.22, 0.86, 0.26, 0.16);
  // Tertiary flanking tilted ice needle (left-back)
  appendFrostSpire(positions, colors, -0.24, -0.16, 0.19, 0.72, -0.22, -0.18);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingSnowAccumulation3D: React.FC<LivingSnowAccumulation3DProps> = ({
  grid,
  snow,
  atmosphere,
  flow,
  moisture,
  stepSimulation = false,
  prefersReducedMotion = false,
  enableShadows = true,
  snowMultiplier = 1.0,
}) => {
  const snowdriftMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const frostCrystalMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const snowMultiplierRef = useRef(snowMultiplier);
  snowMultiplierRef.current = snowMultiplier;
  const prevDriftCountRef = useRef(0);
  const prevCrystalCountRef = useRef(0);

  const snowdriftGeo = useMemo(() => createSnowdriftMoundGeometry(), []);
  const frostCrystalGeo = useMemo(() => createFrostCrystalGeometry(), []);

  const snowdriftMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  const frostCrystalMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e6f7ff',
        vertexColors: true,
        roughness: 0.18,
        metalness: 0.16,
        emissive: new THREE.Color('#276a8c'),
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.86,
        flatShading: true,
      }),
    [],
  );

  // Seed deterministic per-instance color variation once on mount (zero GC in render loop)
  useEffect(() => {
    const tint = new THREE.Color();

    const drifts = snowdriftMeshRef.current;
    if (drifts) {
      for (let i = 0; i < MAX_LIVING_SNOWDRIFTS; i += 1) {
        tint.set(SNOWDRIFT_TINT_PALETTE[i % SNOWDRIFT_TINT_PALETTE.length]);
        drifts.setColorAt(i, tint);
      }
      if (drifts.instanceColor) drifts.instanceColor.needsUpdate = true;
      drifts.count = 0;
    }

    const crystals = frostCrystalMeshRef.current;
    if (crystals) {
      for (let i = 0; i < MAX_LIVING_FROST_CRYSTALS; i += 1) {
        tint.set(FROST_CRYSTAL_TINT_PALETTE[i % FROST_CRYSTAL_TINT_PALETTE.length]);
        crystals.setColorAt(i, tint);
      }
      if (crystals.instanceColor) crystals.instanceColor.needsUpdate = true;
      crystals.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingSnowAccumulationResources(
        snowdriftGeo,
        frostCrystalGeo,
        snowdriftMat,
        frostCrystalMat,
      );
    },
    [snowdriftGeo, frostCrystalGeo, snowdriftMat, frostCrystalMat],
  );

  // Reusable step options ref (zero per-frame allocations)
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    moisture: moisture ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame((_, delta) => {
    if (stepSimulation && atmosphere) {
      stepLivingSnowAccumulation(grid, atmosphere, snow, delta, stepOptionsRef.current);
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    const rawSnowMul = snowMultiplierRef.current;
    const safeSnowMul =
      typeof rawSnowMul === 'number' && Number.isFinite(rawSnowMul) && rawSnowMul > 0
        ? Math.min(1.0, rawSnowMul)
        : 1.0;

    const drifts = snowdriftMeshRef.current;
    if (drifts) {
      const nextDriftCount = writeLivingSnowdriftMatrices(
        grid,
        snow,
        drifts.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      const targetDriftCount = Math.min(
        nextDriftCount,
        Math.max(0, Math.round(nextDriftCount * safeSnowMul)),
      );
      drifts.count = targetDriftCount;
      if (targetDriftCount > 0 || prevDriftCountRef.current > 0) {
        drifts.instanceMatrix.needsUpdate = true;
        prevDriftCountRef.current = targetDriftCount;
      }
    }

    const crystals = frostCrystalMeshRef.current;
    if (crystals) {
      const nextCrystalCount = writeLivingFrostCrystalMatrices(
        grid,
        snow,
        crystals.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      const targetCrystalCount = Math.min(
        nextCrystalCount,
        Math.max(0, Math.round(nextCrystalCount * safeSnowMul)),
      );
      crystals.count = targetCrystalCount;
      if (targetCrystalCount > 0 || prevCrystalCountRef.current > 0) {
        crystals.instanceMatrix.needsUpdate = true;
        prevCrystalCountRef.current = targetCrystalCount;
      }
    }
  });

  return (
    <group name="living_snow_accumulation_3d">
      <instancedMesh
        ref={snowdriftMeshRef}
        args={[snowdriftGeo, snowdriftMat, MAX_LIVING_SNOWDRIFTS]}
        frustumCulled={false}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
      />
      <instancedMesh
        ref={frostCrystalMeshRef}
        args={[frostCrystalGeo, frostCrystalMat, MAX_LIVING_FROST_CRYSTALS]}
        frustumCulled={false}
        renderOrder={3}
      />
    </group>
  );
};

export default LivingSnowAccumulation3D;
