import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingHydraulicErosionState } from '../utils/livingHydraulicErosionEngine';
import {
  disposeLivingGeothermalResources,
  LivingGeothermalVentsState,
  MAX_LIVING_GEOTHERMAL_VENTS,
  MAX_LIVING_MINERAL_CHIMNEYS,
  MAX_LIVING_STEAM_PLUMES,
  stepLivingGeothermalVents,
  writeLivingGeothermalVentMatrices,
  writeLivingMineralChimneyMatrices,
  writeLivingThermalSteamMatrices,
} from '../utils/livingGeothermalVentsEngine';

export interface LivingGeothermalVents3DProps {
  grid: LivingTerrainGrid;
  geothermal: LivingGeothermalVentsState;
  flow?: LivingWaterFlowState;
  snow?: LivingSnowAccumulationState;
  moisture?: LivingSoilMoistureState;
  atmosphere?: LivingAtmosphereState;
  erosion?: LivingHydraulicErosionState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const VENT_TINT_PALETTE = [
  '#f0dec0',
  '#e7cfa8',
  '#f5e7cf',
  '#dcc196',
  '#ecd7b4',
] as const;

const CHIMNEY_TINT_PALETTE = [
  '#e4be73',
  '#d29f58',
  '#ede0be',
  '#c48c4d',
  '#dfba6c',
] as const;

const STEAM_TINT_PALETTE = [
  '#edf8fa',
  '#d8eff3',
  '#f6fbfc',
  '#cce6ec',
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
 * Builds a composite 3-part low-poly stepped travertine & basalt geothermal vent caldera
 * pivoted flush at y = 0:
 * (1) Dark basalt outer collar skirt,
 * (2) Stepped ochre/ivory travertine mineral shelf lip,
 * (3) Recessed luminous turquoise-mineral thermal pool center.
 */
export function createGeothermalVentRimGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 9;

  const basaltBase: readonly [number, number, number] = [0.24, 0.25, 0.28];
  const travertineShelf: readonly [number, number, number] = [0.82, 0.68, 0.45];
  const calciteLip: readonly [number, number, number] = [0.95, 0.89, 0.74];
  const poolEdge: readonly [number, number, number] = [0.16, 0.74, 0.72];
  const poolCenter: readonly [number, number, number] = [0.46, 0.95, 0.91];

  const outerR = 1.02;
  const shelfR = 0.76;
  const lipR = 0.56;
  const innerPoolR = 0.42;

  const shelfY = 0.48;
  const lipY = 0.92;
  const poolY = 0.64;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const j0 = 0.92 + 0.14 * Math.sin(a0 * 3 + 0.5);
    const j1 = 0.92 + 0.14 * Math.sin(a1 * 3 + 0.5);

    const ox0 = Math.cos(a0) * outerR * j0;
    const oz0 = Math.sin(a0) * outerR * j0;
    const ox1 = Math.cos(a1) * outerR * j1;
    const oz1 = Math.sin(a1) * outerR * j1;

    const sx0 = Math.cos(a0) * shelfR * j0;
    const sz0 = Math.sin(a0) * shelfR * j0;
    const sx1 = Math.cos(a1) * shelfR * j1;
    const sz1 = Math.sin(a1) * shelfR * j1;

    const lx0 = Math.cos(a0) * lipR * (0.94 + 0.08 * Math.cos(a0 * 2));
    const lz0 = Math.sin(a0) * lipR * (0.94 + 0.08 * Math.cos(a0 * 2));
    const lx1 = Math.cos(a1) * lipR * (0.94 + 0.08 * Math.cos(a1 * 2));
    const lz1 = Math.sin(a1) * lipR * (0.94 + 0.08 * Math.cos(a1 * 2));

    const px0 = Math.cos(a0) * innerPoolR;
    const pz0 = Math.sin(a0) * innerPoolR;
    const px1 = Math.cos(a1) * innerPoolR;
    const pz1 = Math.sin(a1) * innerPoolR;

    const ly0 = lipY * (0.94 + 0.1 * Math.sin(a0 * 2));
    const ly1 = lipY * (0.94 + 0.1 * Math.sin(a1 * 2));

    // Part 1: Outer basalt-to-travertine sloped skirt
    pushColoredTriangle(
      positions, colors,
      ox0, 0, oz0, basaltBase[0], basaltBase[1], basaltBase[2],
      sx0, shelfY, sz0, travertineShelf[0], travertineShelf[1], travertineShelf[2],
      ox1, 0, oz1, basaltBase[0], basaltBase[1], basaltBase[2],
    );
    pushColoredTriangle(
      positions, colors,
      ox1, 0, oz1, basaltBase[0], basaltBase[1], basaltBase[2],
      sx0, shelfY, sz0, travertineShelf[0], travertineShelf[1], travertineShelf[2],
      sx1, shelfY, sz1, travertineShelf[0], travertineShelf[1], travertineShelf[2],
    );

    // Part 2: Upper travertine mineral terrace rim rising to ivory calcite lip
    pushColoredTriangle(
      positions, colors,
      sx0, shelfY, sz0, travertineShelf[0], travertineShelf[1], travertineShelf[2],
      lx0, ly0, lz0, calciteLip[0], calciteLip[1], calciteLip[2],
      sx1, shelfY, sz1, travertineShelf[0], travertineShelf[1], travertineShelf[2],
    );
    pushColoredTriangle(
      positions, colors,
      sx1, shelfY, sz1, travertineShelf[0], travertineShelf[1], travertineShelf[2],
      lx0, ly0, lz0, calciteLip[0], calciteLip[1], calciteLip[2],
      lx1, ly1, lz1, calciteLip[0], calciteLip[1], calciteLip[2],
    );

    // Inner caldera wall dipping down into the hot spring pool
    pushColoredTriangle(
      positions, colors,
      lx0, ly0, lz0, calciteLip[0], calciteLip[1], calciteLip[2],
      px0, poolY, pz0, poolEdge[0], poolEdge[1], poolEdge[2],
      lx1, ly1, lz1, calciteLip[0], calciteLip[1], calciteLip[2],
    );
    pushColoredTriangle(
      positions, colors,
      lx1, ly1, lz1, calciteLip[0], calciteLip[1], calciteLip[2],
      px0, poolY, pz0, poolEdge[0], poolEdge[1], poolEdge[2],
      px1, poolY, pz1, poolEdge[0], poolEdge[1], poolEdge[2],
    );

    // Part 3: Recessed glowing turquoise hot-spring basin disc
    pushColoredTriangle(
      positions, colors,
      px0, poolY, pz0, poolEdge[0], poolEdge[1], poolEdge[2],
      0, poolY + 0.04, 0, poolCenter[0], poolCenter[1], poolCenter[2],
      px1, poolY, pz1, poolEdge[0], poolEdge[1], poolEdge[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function appendMineralSpire(
  positions: number[],
  colors: number[],
  offsetX: number,
  offsetZ: number,
  baseRadius: number,
  topRadius: number,
  height: number,
  sides: number,
  angleOffset: number,
  baseCol: readonly [number, number, number],
  midCol: readonly [number, number, number],
  tipCol: readonly [number, number, number],
): void {
  const shoulderY = height * 0.68;
  for (let i = 0; i < sides; i += 1) {
    const a0 = angleOffset + (i / sides) * Math.PI * 2;
    const a1 = angleOffset + ((i + 1) / sides) * Math.PI * 2;

    const bx0 = offsetX + Math.cos(a0) * baseRadius;
    const bz0 = offsetZ + Math.sin(a0) * baseRadius;
    const bx1 = offsetX + Math.cos(a1) * baseRadius;
    const bz1 = offsetZ + Math.sin(a1) * baseRadius;

    const sx0 = offsetX + Math.cos(a0) * topRadius;
    const sz0 = offsetZ + Math.sin(a0) * topRadius;
    const sx1 = offsetX + Math.cos(a1) * topRadius;
    const sz1 = offsetZ + Math.sin(a1) * topRadius;

    pushColoredTriangle(
      positions, colors,
      bx0, 0, bz0, baseCol[0], baseCol[1], baseCol[2],
      sx0, shoulderY, sz0, midCol[0], midCol[1], midCol[2],
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
      sx0, shoulderY, sz0, midCol[0], midCol[1], midCol[2],
      sx1, shoulderY, sz1, midCol[0], midCol[1], midCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      sx0, shoulderY, sz0, midCol[0], midCol[1], midCol[2],
      offsetX, height, offsetZ, tipCol[0], tipCol[1], tipCol[2],
      sx1, shoulderY, sz1, midCol[0], midCol[1], midCol[2],
    );
  }
}

/**
 * Builds a composite 3-spire low-poly sulfur & calcite fumarole mineral chimney cluster
 * pivoted flush at y = 0.
 */
export function createMineralChimneyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  // Primary tall sulfur-ochre fumarole spire
  appendMineralSpire(
    positions,
    colors,
    0,
    0,
    0.54,
    0.3,
    1.0,
    6,
    0.15,
    [0.34, 0.3, 0.26],
    [0.84, 0.66, 0.34],
    [0.98, 0.89, 0.56],
  );

  // Secondary pale calcite side crystal
  appendMineralSpire(
    positions,
    colors,
    0.42,
    0.22,
    0.32,
    0.16,
    0.66,
    5,
    0.9,
    [0.36, 0.35, 0.33],
    [0.82, 0.78, 0.68],
    [0.96, 0.94, 0.86],
  );

  // Tertiary warm mineral nodule
  appendMineralSpire(
    positions,
    colors,
    -0.36,
    -0.24,
    0.28,
    0.14,
    0.48,
    5,
    1.7,
    [0.3, 0.34, 0.34],
    [0.42, 0.74, 0.69],
    [0.75, 0.92, 0.88],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function appendBillowLobe(
  positions: number[],
  colors: number[],
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  sides: number,
  lowCol: readonly [number, number, number],
  midCol: readonly [number, number, number],
  topCol: readonly [number, number, number],
): void {
  const botY = Math.max(0, cy - ry);
  const topY = cy + ry;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * rx;
    const z0 = cz + Math.sin(a0) * rz;
    const x1 = cx + Math.cos(a1) * rx;
    const z1 = cz + Math.sin(a1) * rz;

    pushColoredTriangle(
      positions, colors,
      cx, topY, cz, topCol[0], topCol[1], topCol[2],
      x0, cy, z0, midCol[0], midCol[1], midCol[2],
      x1, cy, z1, midCol[0], midCol[1], midCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      cx, botY, cz, lowCol[0], lowCol[1], lowCol[2],
      x1, cy, z1, midCol[0], midCol[1], midCol[2],
      x0, cy, z0, midCol[0], midCol[1], midCol[2],
    );
  }
}

/**
 * Builds a composite 3-lobe low-poly rising steam puff cluster pivoted flush at y = 0.
 */
export function createThermalSteamPuffGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const lowCol: readonly [number, number, number] = [0.76, 0.88, 0.91];
  const midCol: readonly [number, number, number] = [0.9, 0.96, 0.98];
  const topCol: readonly [number, number, number] = [0.99, 1.0, 1.0];

  appendBillowLobe(positions, colors, 0, 0.56, 0, 0.68, 0.56, 0.64, 6, lowCol, midCol, topCol);
  appendBillowLobe(positions, colors, 0.44, 0.44, 0.22, 0.44, 0.38, 0.42, 5, lowCol, midCol, topCol);
  appendBillowLobe(positions, colors, -0.38, 0.52, -0.24, 0.4, 0.36, 0.38, 5, lowCol, midCol, topCol);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingGeothermalVents3D: React.FC<LivingGeothermalVents3DProps> = ({
  grid,
  geothermal,
  flow,
  snow,
  moisture,
  atmosphere,
  erosion,
  stepSimulation = false,
  prefersReducedMotion = false,
}) => {
  const ventMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const chimneyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const steamMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const ventGeo = useMemo(() => createGeothermalVentRimGeometry(), []);
  const chimneyGeo = useMemo(() => createMineralChimneyGeometry(), []);
  const steamGeo = useMemo(() => createThermalSteamPuffGeometry(), []);

  // Varied PBR roughness & metalness across adjacent mineral/steam materials
  const ventMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.05,
        flatShading: true,
      }),
    [],
  );

  const chimneyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.46,
        metalness: 0.16,
        flatShading: true,
      }),
    [],
  );

  const steamMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.42,
        blending: THREE.NormalBlending,
        depthWrite: false,
        flatShading: true,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance colors once on mount (zero GC in render loop)
  useEffect(() => {
    const tint = new THREE.Color();

    const vents = ventMeshRef.current;
    if (vents) {
      for (let i = 0; i < MAX_LIVING_GEOTHERMAL_VENTS; i += 1) {
        tint.set(VENT_TINT_PALETTE[i % VENT_TINT_PALETTE.length]);
        vents.setColorAt(i, tint);
      }
      if (vents.instanceColor) vents.instanceColor.needsUpdate = true;
      vents.count = 0;
    }

    const chimneys = chimneyMeshRef.current;
    if (chimneys) {
      for (let i = 0; i < MAX_LIVING_MINERAL_CHIMNEYS; i += 1) {
        tint.set(CHIMNEY_TINT_PALETTE[i % CHIMNEY_TINT_PALETTE.length]);
        chimneys.setColorAt(i, tint);
      }
      if (chimneys.instanceColor) chimneys.instanceColor.needsUpdate = true;
      chimneys.count = 0;
    }

    const steam = steamMeshRef.current;
    if (steam) {
      for (let i = 0; i < MAX_LIVING_STEAM_PLUMES; i += 1) {
        tint.set(STEAM_TINT_PALETTE[i % STEAM_TINT_PALETTE.length]);
        steam.setColorAt(i, tint);
      }
      if (steam.instanceColor) steam.instanceColor.needsUpdate = true;
      steam.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingGeothermalResources(
        ventGeo,
        chimneyGeo,
        steamGeo,
        ventMat,
        chimneyMat,
        steamMat,
      );
    },
    [ventGeo, chimneyGeo, steamGeo, ventMat, chimneyMat, steamMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    snow: snow ?? null,
    moisture: moisture ?? null,
    atmosphere: atmosphere ?? null,
    erosion: erosion ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.erosion = erosion ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingGeothermalVents(grid, geothermal, delta, stepOptionsRef.current);
    }

    const vents = ventMeshRef.current;
    const chimneys = chimneyMeshRef.current;
    const steam = steamMeshRef.current;

    if (!geothermal.enabled) {
      if (vents && vents.count !== 0) vents.count = 0;
      if (chimneys && chimneys.count !== 0) chimneys.count = 0;
      if (steam && steam.count !== 0) steam.count = 0;
      return;
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    if (vents) {
      vents.count = writeLivingGeothermalVentMatrices(
        grid,
        geothermal,
        vents.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      vents.instanceMatrix.needsUpdate = true;
    }

    if (chimneys) {
      chimneys.count = writeLivingMineralChimneyMatrices(
        grid,
        geothermal,
        chimneys.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      chimneys.instanceMatrix.needsUpdate = true;
    }

    if (steam) {
      steam.count = writeLivingThermalSteamMatrices(
        geothermal,
        steam.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      steam.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="living_geothermal_vents_3d">
      <instancedMesh
        ref={ventMeshRef}
        args={[ventGeo, ventMat, MAX_LIVING_GEOTHERMAL_VENTS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={chimneyMeshRef}
        args={[chimneyGeo, chimneyMat, MAX_LIVING_MINERAL_CHIMNEYS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={steamMeshRef}
        args={[steamGeo, steamMat, MAX_LIVING_STEAM_PLUMES]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
};

export default LivingGeothermalVents3D;
