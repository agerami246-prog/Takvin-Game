import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingForestGroveState } from '../utils/livingForestGroveEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import {
  disposeLivingAeolianResources,
  LivingAeolianWindState,
  MAX_LIVING_AEOLIAN_DUNES,
  MAX_LIVING_WIND_RIBBONS,
  MAX_LIVING_YARDANG_SPIRES,
  stepLivingAeolianWind,
  writeLivingAeolianDuneMatrices,
  writeLivingWindRibbonMatrices,
  writeLivingYardangSpireMatrices,
} from '../utils/livingAeolianWindEngine';

export interface LivingAeolianWind3DProps {
  grid: LivingTerrainGrid;
  aeolian: LivingAeolianWindState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  forest?: LivingForestGroveState;
  atmosphere?: LivingAtmosphereState;
  snow?: LivingSnowAccumulationState;
  geothermal?: LivingGeothermalVentsState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  scaleMultiplier?: number;
}

const DUNE_TINT_PALETTE = [
  '#f4dca4',
  '#ebd092',
  '#f8e5b8',
  '#e2c27f',
  '#f0d69b',
] as const;

const YARDANG_TINT_PALETTE = [
  '#c99666',
  '#b98153',
  '#d7a97a',
  '#a9744a',
  '#c48f60',
] as const;

const RIBBON_TINT_PALETTE = [
  '#f7efd8',
  '#e5f4f5',
  '#fdf6e2',
  '#d9ecee',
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
 * Builds a composite low-poly barchan (crescent) sand dune pivoted flush at y = 0:
 * (1) Gentle windward rippled slope apron,
 * (2) Sweeping curved sunlit ridge crest with twin downwind horns,
 * (3) Steep shaded lee-side slip-face.
 */
export function createAeolianSandDuneGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const segments = 8;

  const windwardBase: readonly [number, number, number] = [0.76, 0.62, 0.39];
  const windwardMid: readonly [number, number, number] = [0.89, 0.76, 0.5];
  const sunlitCrest: readonly [number, number, number] = [0.98, 0.89, 0.67];
  const slipFace: readonly [number, number, number] = [0.68, 0.53, 0.32];

  for (let i = 0; i < segments; i += 1) {
    const u0 = -1 + (i / segments) * 2;
    const u1 = -1 + ((i + 1) / segments) * 2;

    const arch0 = Math.max(0.06, 1 - u0 * u0);
    const arch1 = Math.max(0.06, 1 - u1 * u1);

    // Crescent curvature: horns extend downwind (+Z)
    const hornCurve0 = u0 * u0 * 0.62;
    const hornCurve1 = u1 * u1 * 0.62;

    const x0 = u0 * 1.05;
    const x1 = u1 * 1.05;

    // Windward toe (-Z)
    const wx0 = x0 * 1.02;
    const wz0 = -0.78 + hornCurve0 * 0.72;
    const wx1 = x1 * 1.02;
    const wz1 = -0.78 + hornCurve1 * 0.72;

    // Windward mid ripple terrace
    const mx0 = x0 * 0.96;
    const my0 = arch0 * 0.54;
    const mz0 = -0.26 + hornCurve0 * 0.84;
    const mx1 = x1 * 0.96;
    const my1 = arch1 * 0.54;
    const mz1 = -0.26 + hornCurve1 * 0.84;

    // Sharp dune ridge crest
    const cx0 = x0 * 0.88;
    const cy0 = arch0 * 1.0;
    const cz0 = 0.16 + hornCurve0 * 0.94;
    const cx1 = x1 * 0.88;
    const cy1 = arch1 * 1.0;
    const cz1 = 0.16 + hornCurve1 * 0.94;

    // Steep downwind lee-side toe (+Z)
    const lx0 = x0 * 0.94;
    const lz0 = 0.54 + hornCurve0 * 0.98;
    const lx1 = x1 * 0.94;
    const lz1 = 0.54 + hornCurve1 * 0.98;

    // Part 1: Lower windward ramp
    pushColoredTriangle(
      positions, colors,
      wx0, 0, wz0, windwardBase[0], windwardBase[1], windwardBase[2],
      mx0, my0, mz0, windwardMid[0], windwardMid[1], windwardMid[2],
      wx1, 0, wz1, windwardBase[0], windwardBase[1], windwardBase[2],
    );
    pushColoredTriangle(
      positions, colors,
      wx1, 0, wz1, windwardBase[0], windwardBase[1], windwardBase[2],
      mx0, my0, mz0, windwardMid[0], windwardMid[1], windwardMid[2],
      mx1, my1, mz1, windwardMid[0], windwardMid[1], windwardMid[2],
    );

    // Part 2: Upper sunlit windward shoulder to ridge crest
    pushColoredTriangle(
      positions, colors,
      mx0, my0, mz0, windwardMid[0], windwardMid[1], windwardMid[2],
      cx0, cy0, cz0, sunlitCrest[0], sunlitCrest[1], sunlitCrest[2],
      mx1, my1, mz1, windwardMid[0], windwardMid[1], windwardMid[2],
    );
    pushColoredTriangle(
      positions, colors,
      mx1, my1, mz1, windwardMid[0], windwardMid[1], windwardMid[2],
      cx0, cy0, cz0, sunlitCrest[0], sunlitCrest[1], sunlitCrest[2],
      cx1, cy1, cz1, sunlitCrest[0], sunlitCrest[1], sunlitCrest[2],
    );

    // Part 3: Steep shaded leeward slip-face
    pushColoredTriangle(
      positions, colors,
      cx0, cy0, cz0, sunlitCrest[0], sunlitCrest[1], sunlitCrest[2],
      lx0, 0, lz0, slipFace[0], slipFace[1], slipFace[2],
      cx1, cy1, cz1, sunlitCrest[0], sunlitCrest[1], sunlitCrest[2],
    );
    pushColoredTriangle(
      positions, colors,
      cx1, cy1, cz1, sunlitCrest[0], sunlitCrest[1], sunlitCrest[2],
      lx0, 0, lz0, slipFace[0], slipFace[1], slipFace[2],
      lx1, 0, lz1, slipFace[0], slipFace[1], slipFace[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function appendYardangFin(
  positions: number[],
  colors: number[],
  offsetX: number,
  offsetZ: number,
  halfWidthX: number,
  halfLengthZ: number,
  height: number,
  waistRatio: number,
  baseCol: readonly [number, number, number],
  waistCol: readonly [number, number, number],
  capCol: readonly [number, number, number],
): void {
  const sides = 6;
  const waistY = height * 0.44;
  const capY = height * 0.84;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const bx0 = offsetX + Math.cos(a0) * halfWidthX;
    const bz0 = offsetZ + Math.sin(a0) * halfLengthZ;
    const bx1 = offsetX + Math.cos(a1) * halfWidthX;
    const bz1 = offsetZ + Math.sin(a1) * halfLengthZ;

    // Wind-undercut narrow waist
    const wx0 = offsetX + Math.cos(a0) * halfWidthX * waistRatio;
    const wz0 = offsetZ + Math.sin(a0) * halfLengthZ * (waistRatio + 0.12);
    const wx1 = offsetX + Math.cos(a1) * halfWidthX * waistRatio;
    const wz1 = offsetZ + Math.sin(a1) * halfLengthZ * (waistRatio + 0.12);

    // Flared resistant sandstone caprock
    const cx0 = offsetX + Math.cos(a0) * halfWidthX * 0.86;
    const cz0 = offsetZ + Math.sin(a0) * halfLengthZ * 0.92;
    const cx1 = offsetX + Math.cos(a1) * halfWidthX * 0.86;
    const cz1 = offsetZ + Math.sin(a1) * halfLengthZ * 0.92;

    pushColoredTriangle(
      positions, colors,
      bx0, 0, bz0, baseCol[0], baseCol[1], baseCol[2],
      wx0, waistY, wz0, waistCol[0], waistCol[1], waistCol[2],
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      bx1, 0, bz1, baseCol[0], baseCol[1], baseCol[2],
      wx0, waistY, wz0, waistCol[0], waistCol[1], waistCol[2],
      wx1, waistY, wz1, waistCol[0], waistCol[1], waistCol[2],
    );

    pushColoredTriangle(
      positions, colors,
      wx0, waistY, wz0, waistCol[0], waistCol[1], waistCol[2],
      cx0, capY, cz0, capCol[0], capCol[1], capCol[2],
      wx1, waistY, wz1, waistCol[0], waistCol[1], waistCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      wx1, waistY, wz1, waistCol[0], waistCol[1], waistCol[2],
      cx0, capY, cz0, capCol[0], capCol[1], capCol[2],
      cx1, capY, cz1, capCol[0], capCol[1], capCol[2],
    );

    // Top flat-faceted weathered crown
    pushColoredTriangle(
      positions, colors,
      cx0, capY, cz0, capCol[0], capCol[1], capCol[2],
      offsetX, height, offsetZ + halfLengthZ * 0.12, capCol[0], capCol[1], capCol[2],
      cx1, capY, cz1, capCol[0], capCol[1], capCol[2],
    );
  }
}

/**
 * Builds a composite 3-part wind-carved sandstone yardang outcrop pivoted flush at y = 0:
 * (1) Tall streamlined wind-undercut primary sandstone fin,
 * (2) Flanking wind-abraded buttress ridge,
 * (3) Low weathered basal scree pedestal.
 */
export function createWindCarvedYardangGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  appendYardangFin(
    positions,
    colors,
    0,
    0,
    0.46,
    0.82,
    1.0,
    0.66,
    [0.48, 0.35, 0.25],
    [0.72, 0.51, 0.34],
    [0.88, 0.72, 0.49],
  );

  appendYardangFin(
    positions,
    colors,
    0.36,
    -0.24,
    0.28,
    0.52,
    0.62,
    0.72,
    [0.44, 0.33, 0.24],
    [0.66, 0.48, 0.33],
    [0.82, 0.66, 0.46],
  );

  appendYardangFin(
    positions,
    colors,
    -0.34,
    0.26,
    0.3,
    0.46,
    0.4,
    0.82,
    [0.42, 0.34, 0.27],
    [0.61, 0.47, 0.35],
    [0.76, 0.62, 0.44],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a sleek double-tapered aerodynamic wind-stream ribbon (aligned along +Z)
 * with subtle arch camber and luminous sand/air highlight gradient.
 */
export function createWindRibbonStreamGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const segments = 6;

  const tailCol: readonly [number, number, number] = [0.78, 0.88, 0.9];
  const coreCol: readonly [number, number, number] = [0.99, 0.96, 0.86];
  const tipCol: readonly [number, number, number] = [0.92, 0.97, 0.99];

  for (let i = 0; i < segments; i += 1) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;

    const z0 = (t0 - 0.5) * 2.0;
    const z1 = (t1 - 0.5) * 2.0;

    const env0 = Math.sin(t0 * Math.PI);
    const env1 = Math.sin(t1 * Math.PI);

    const w0 = 0.55 * env0;
    const w1 = 0.55 * env1;
    const h0 = 0.24 * env0;
    const h1 = 0.24 * env1;

    const sway0 = Math.sin(t0 * Math.PI * 2) * 0.16;
    const sway1 = Math.sin(t1 * Math.PI * 2) * 0.16;
    const arch0 = Math.sin(t0 * Math.PI) * 0.18;
    const arch1 = Math.sin(t1 * Math.PI) * 0.18;

    const c0 = t0 < 0.5 ? tailCol : tipCol;
    const c1 = t1 < 0.5 ? tailCol : tipCol;

    // Upper aerodynamic ribbon deck (left & right facets)
    pushColoredTriangle(
      positions, colors,
      sway0 - w0, arch0, z0, c0[0], c0[1], c0[2],
      sway0, arch0 + h0, z0, coreCol[0], coreCol[1], coreCol[2],
      sway1 - w1, arch1, z1, c1[0], c1[1], c1[2],
    );
    pushColoredTriangle(
      positions, colors,
      sway1 - w1, arch1, z1, c1[0], c1[1], c1[2],
      sway0, arch0 + h0, z0, coreCol[0], coreCol[1], coreCol[2],
      sway1, arch1 + h1, z1, coreCol[0], coreCol[1], coreCol[2],
    );

    pushColoredTriangle(
      positions, colors,
      sway0, arch0 + h0, z0, coreCol[0], coreCol[1], coreCol[2],
      sway0 + w0, arch0, z0, c0[0], c0[1], c0[2],
      sway1, arch1 + h1, z1, coreCol[0], coreCol[1], coreCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      sway1, arch1 + h1, z1, coreCol[0], coreCol[1], coreCol[2],
      sway0 + w0, arch0, z0, c0[0], c0[1], c0[2],
      sway1 + w1, arch1, z1, c1[0], c1[1], c1[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingAeolianWind3D: React.FC<LivingAeolianWind3DProps> = ({
  grid,
  aeolian,
  flow,
  moisture,
  forest,
  atmosphere,
  snow,
  geothermal,
  stepSimulation = false,
  prefersReducedMotion = false,
  scaleMultiplier = 1,
}) => {
  const duneMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const yardangMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribbonMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const duneGeo = useMemo(() => createAeolianSandDuneGeometry(), []);
  const yardangGeo = useMemo(() => createWindCarvedYardangGeometry(), []);
  const ribbonGeo = useMemo(() => createWindRibbonStreamGeometry(), []);

  // Varied PBR roughness & metalness across sand dunes, carved sandstone yardangs, and wind ribbons
  const duneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  const yardangMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.08,
        flatShading: true,
      }),
    [],
  );

  const ribbonMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.04,
        transparent: true,
        opacity: 0.42,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        flatShading: true,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance colors once on mount (zero GC in render loop)
  useEffect(() => {
    const tint = new THREE.Color();

    const dunes = duneMeshRef.current;
    if (dunes) {
      for (let i = 0; i < MAX_LIVING_AEOLIAN_DUNES; i += 1) {
        tint.set(DUNE_TINT_PALETTE[i % DUNE_TINT_PALETTE.length]);
        dunes.setColorAt(i, tint);
      }
      if (dunes.instanceColor) dunes.instanceColor.needsUpdate = true;
      dunes.count = 0;
    }

    const yardangs = yardangMeshRef.current;
    if (yardangs) {
      for (let i = 0; i < MAX_LIVING_YARDANG_SPIRES; i += 1) {
        tint.set(YARDANG_TINT_PALETTE[i % YARDANG_TINT_PALETTE.length]);
        yardangs.setColorAt(i, tint);
      }
      if (yardangs.instanceColor) yardangs.instanceColor.needsUpdate = true;
      yardangs.count = 0;
    }

    const ribbons = ribbonMeshRef.current;
    if (ribbons) {
      for (let i = 0; i < MAX_LIVING_WIND_RIBBONS; i += 1) {
        tint.set(RIBBON_TINT_PALETTE[i % RIBBON_TINT_PALETTE.length]);
        ribbons.setColorAt(i, tint);
      }
      if (ribbons.instanceColor) ribbons.instanceColor.needsUpdate = true;
      ribbons.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingAeolianResources(
        duneGeo,
        yardangGeo,
        ribbonGeo,
        duneMat,
        yardangMat,
        ribbonMat,
      );
    },
    [duneGeo, yardangGeo, ribbonGeo, duneMat, yardangMat, ribbonMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    moisture: moisture ?? null,
    forest: forest ?? null,
    atmosphere: atmosphere ?? null,
    snow: snow ?? null,
    geothermal: geothermal ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.forest = forest ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const writeOptionsRef = useRef({
    prefersReducedMotion,
    scaleMultiplier,
  });
  writeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  writeOptionsRef.current.scaleMultiplier = scaleMultiplier;

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingAeolianWind(grid, aeolian, delta, stepOptionsRef.current);
    }

    const dunes = duneMeshRef.current;
    const yardangs = yardangMeshRef.current;
    const ribbons = ribbonMeshRef.current;

    if (!aeolian.enabled) {
      if (dunes && dunes.count !== 0) dunes.count = 0;
      if (yardangs && yardangs.count !== 0) yardangs.count = 0;
      if (ribbons && ribbons.count !== 0) ribbons.count = 0;
      return;
    }

    const writeOptions = writeOptionsRef.current;

    if (dunes) {
      dunes.count = writeLivingAeolianDuneMatrices(
        grid,
        aeolian,
        dunes.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      dunes.instanceMatrix.needsUpdate = true;
    }

    if (yardangs) {
      yardangs.count = writeLivingYardangSpireMatrices(
        grid,
        aeolian,
        yardangs.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      yardangs.instanceMatrix.needsUpdate = true;
    }

    if (ribbons) {
      ribbons.count = writeLivingWindRibbonMatrices(
        aeolian,
        ribbons.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      ribbons.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="living_aeolian_wind_3d">
      <instancedMesh
        ref={duneMeshRef}
        args={[duneGeo, duneMat, MAX_LIVING_AEOLIAN_DUNES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={yardangMeshRef}
        args={[yardangGeo, yardangMat, MAX_LIVING_YARDANG_SPIRES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={ribbonMeshRef}
        args={[ribbonGeo, ribbonMat, MAX_LIVING_WIND_RIBBONS]}
        frustumCulled={false}
        renderOrder={5}
      />
    </group>
  );
};

export default LivingAeolianWind3D;
