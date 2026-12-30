import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingWeatherCloudsState } from '../utils/livingWeatherCloudsEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingTectonicVolcanismState } from '../utils/livingTectonicVolcanismEngine';
import type { LivingCrystalGeodeState } from '../utils/livingCrystalGeodeEngine';
import type { LivingCoralReefState } from '../utils/livingCoralReefEngine';
import {
  disposeLivingMangroveEstuaryResources,
  type LivingMangroveEstuaryState,
  MANGROVE_KIND_AVICENNIA,
  MANGROVE_KIND_ESTUARY_SHRUB,
  MANGROVE_KIND_STILT,
  MAX_LIVING_ESTUARY_MOTES,
  MAX_LIVING_MANGROVE_TREES,
  MAX_LIVING_PNEUMATOPHORES,
  stepLivingMangroveEstuary,
  writeLivingEstuaryMoteMatrices,
  writeLivingMangroveTreeMatrices,
  writeLivingPneumatophoreMatrices,
} from '../utils/livingMangroveEstuaryEngine';

export interface LivingMangroveEstuary3DProps {
  grid: LivingTerrainGrid;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  estuary: LivingMangroveEstuaryState;
  atmosphere?: LivingAtmosphereState;
  weather?: LivingWeatherCloudsState;
  geothermal?: LivingGeothermalVentsState;
  volcanism?: LivingTectonicVolcanismState;
  crystalGeode?: LivingCrystalGeodeState;
  coralReef?: LivingCoralReefState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  scaleMultiplier?: number;
}

const STILT_TINT_PALETTE = ['#e7f7ea', '#d6f0de', '#f0f7e4', '#cdebd8'] as const;
const AVICENNIA_TINT_PALETTE = ['#dff5e4', '#cfead8', '#e8f5dc', '#c3e4d0'] as const;
const SHRUB_TINT_PALETTE = ['#d7f4d2', '#c8ebc7', '#e5f5d0', '#bee3c8'] as const;
const PNEUMATOPHORE_TINT_PALETTE = ['#e8dcc8', '#d7ceb8', '#cfe0c4', '#dfd4be'] as const;
const MOTE_TINT_PALETTE = ['#a7f3d0', '#fde68a', '#6ee7b7', '#bbf7d0'] as const;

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
 * Builds a composite 3-part low-poly Red/Stilt Mangrove (Rhizophora) geometry pivoted flush at y = 0:
 * (1) 5 arching stilt prop roots, (2) Central elevated trunk, (3) 2-tier umbrella canopy foliage.
 */
export function createMangroveStiltTreeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const rootDark: readonly [number, number, number] = [0.27, 0.20, 0.14];
  const trunkWood: readonly [number, number, number] = [0.38, 0.28, 0.19];
  const foliageDeep: readonly [number, number, number] = [0.16, 0.43, 0.23];
  const foliageHighlight: readonly [number, number, number] = [0.31, 0.64, 0.34];

  // Part 1: Stilt Prop Roots (5 arching roots radiating outward and grounded at y = 0)
  const rootCount = 5;
  const rootRadius = 0.46;
  const junctionY = 0.44;

  for (let i = 0; i < rootCount; i += 1) {
    const angle = (i / rootCount) * Math.PI * 2;
    const archMidX = Math.cos(angle) * (rootRadius * 0.72);
    const archMidZ = Math.sin(angle) * (rootRadius * 0.72);
    const archMidY = junctionY * 0.66;

    const footX = Math.cos(angle) * rootRadius;
    const footZ = Math.sin(angle) * rootRadius;

    const sides = 3;
    const legThick = 0.052;
    for (let s = 0; s < sides; s += 1) {
      const sa0 = (s / sides) * Math.PI * 2;
      const sa1 = ((s + 1) / sides) * Math.PI * 2;
      const ox0 = Math.cos(sa0) * legThick;
      const oz0 = Math.sin(sa0) * legThick;
      const ox1 = Math.cos(sa1) * legThick;
      const oz1 = Math.sin(sa1) * legThick;

      pushColoredTriangle(
        positions,
        colors,
        footX + ox0,
        0,
        footZ + oz0,
        rootDark[0],
        rootDark[1],
        rootDark[2],
        archMidX + ox0,
        archMidY,
        archMidZ + oz0,
        trunkWood[0],
        trunkWood[1],
        trunkWood[2],
        footX + ox1,
        0,
        footZ + oz1,
        rootDark[0],
        rootDark[1],
        rootDark[2],
      );

      pushColoredTriangle(
        positions,
        colors,
        archMidX + ox0,
        archMidY,
        archMidZ + oz0,
        trunkWood[0],
        trunkWood[1],
        trunkWood[2],
        0,
        junctionY,
        0,
        trunkWood[0],
        trunkWood[1],
        trunkWood[2],
        archMidX + ox1,
        archMidY,
        archMidZ + oz1,
        trunkWood[0],
        trunkWood[1],
        trunkWood[2],
      );
    }
  }

  // Part 2: Elevated central trunk rising above the root arch junction
  const trunkTopY = 0.96;
  const trunkSides = 5;
  const trunkR = 0.088;
  for (let i = 0; i < trunkSides; i += 1) {
    const a0 = (i / trunkSides) * Math.PI * 2;
    const a1 = ((i + 1) / trunkSides) * Math.PI * 2;
    const x0 = Math.cos(a0) * trunkR;
    const z0 = Math.sin(a0) * trunkR;
    const x1 = Math.cos(a1) * trunkR;
    const z1 = Math.sin(a1) * trunkR;

    pushColoredTriangle(
      positions,
      colors,
      x0,
      junctionY,
      z0,
      trunkWood[0],
      trunkWood[1],
      trunkWood[2],
      0,
      trunkTopY,
      0,
      trunkWood[0],
      trunkWood[1],
      trunkWood[2],
      x1,
      junctionY,
      z1,
      trunkWood[0],
      trunkWood[1],
      trunkWood[2],
    );
  }

  // Part 3: 2-tier umbrella canopy foliage
  const canopyLayers = [
    { yBase: trunkTopY - 0.08, yPeak: trunkTopY + 0.36, radius: 0.54, sides: 6, col: foliageDeep },
    { yBase: trunkTopY + 0.16, yPeak: trunkTopY + 0.62, radius: 0.38, sides: 5, col: foliageHighlight },
  ];

  for (let l = 0; l < canopyLayers.length; l += 1) {
    const layer = canopyLayers[l];
    for (let i = 0; i < layer.sides; i += 1) {
      const a0 = (i / layer.sides) * Math.PI * 2;
      const a1 = ((i + 1) / layer.sides) * Math.PI * 2;
      const x0 = Math.cos(a0) * layer.radius;
      const z0 = Math.sin(a0) * layer.radius;
      const x1 = Math.cos(a1) * layer.radius;
      const z1 = Math.sin(a1) * layer.radius;

      pushColoredTriangle(
        positions,
        colors,
        x0,
        layer.yBase,
        z0,
        layer.col[0],
        layer.col[1],
        layer.col[2],
        0,
        layer.yPeak,
        0,
        foliageHighlight[0],
        foliageHighlight[1],
        foliageHighlight[2],
        x1,
        layer.yBase,
        z1,
        layer.col[0],
        layer.col[1],
        layer.col[2],
      );

      pushColoredTriangle(
        positions,
        colors,
        x1,
        layer.yBase,
        z1,
        foliageDeep[0],
        foliageDeep[1],
        foliageDeep[2],
        0,
        layer.yBase - 0.06,
        0,
        trunkWood[0],
        trunkWood[1],
        trunkWood[2],
        x0,
        layer.yBase,
        z0,
        foliageDeep[0],
        foliageDeep[1],
        foliageDeep[2],
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a composite low-poly Hara / Black Mangrove (Avicennia marina) geometry pivoted at y = 0:
 * (1) Broad buttressed trunk, (2) Spreading lower boughs, (3) Dense salt-hardy two-tier dome crown.
 */
export function createAvicenniaMangroveGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const barkGray: readonly [number, number, number] = [0.39, 0.35, 0.28];
  const crownGreen: readonly [number, number, number] = [0.20, 0.49, 0.29];
  const leafPale: readonly [number, number, number] = [0.36, 0.67, 0.42];

  // Part 1: Flared buttressed trunk
  const trunkSides = 6;
  const baseR = 0.23;
  const midR = 0.11;
  const trunkH = 0.72;

  for (let i = 0; i < trunkSides; i += 1) {
    const a0 = (i / trunkSides) * Math.PI * 2;
    const a1 = ((i + 1) / trunkSides) * Math.PI * 2;
    const bx0 = Math.cos(a0) * baseR;
    const bz0 = Math.sin(a0) * baseR;
    const bx1 = Math.cos(a1) * baseR;
    const bz1 = Math.sin(a1) * baseR;

    const tx0 = Math.cos(a0) * midR;
    const tz0 = Math.sin(a0) * midR;
    const tx1 = Math.cos(a1) * midR;
    const tz1 = Math.sin(a1) * midR;

    pushColoredTriangle(
      positions,
      colors,
      bx0,
      0,
      bz0,
      barkGray[0],
      barkGray[1],
      barkGray[2],
      tx0,
      trunkH,
      tz0,
      barkGray[0],
      barkGray[1],
      barkGray[2],
      bx1,
      0,
      bz1,
      barkGray[0],
      barkGray[1],
      barkGray[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      bx1,
      0,
      bz1,
      barkGray[0],
      barkGray[1],
      barkGray[2],
      tx0,
      trunkH,
      tz0,
      barkGray[0],
      barkGray[1],
      barkGray[2],
      tx1,
      trunkH,
      tz1,
      barkGray[0],
      barkGray[1],
      barkGray[2],
    );
  }

  // Part 2 & 3: Main dome crown + offset secondary bough cluster
  const domes = [
    { cx: 0, cy: trunkH, cz: 0, r: 0.58, peak: 0.48, sides: 7 },
    { cx: 0.24, cy: trunkH - 0.08, cz: 0.16, r: 0.34, peak: 0.30, sides: 5 },
    { cx: -0.22, cy: trunkH - 0.05, cz: -0.14, r: 0.32, peak: 0.28, sides: 5 },
  ];

  for (let d = 0; d < domes.length; d += 1) {
    const dome = domes[d];
    for (let i = 0; i < dome.sides; i += 1) {
      const a0 = (i / dome.sides) * Math.PI * 2;
      const a1 = ((i + 1) / dome.sides) * Math.PI * 2;
      const x0 = dome.cx + Math.cos(a0) * dome.r;
      const z0 = dome.cz + Math.sin(a0) * dome.r;
      const x1 = dome.cx + Math.cos(a1) * dome.r;
      const z1 = dome.cz + Math.sin(a1) * dome.r;

      pushColoredTriangle(
        positions,
        colors,
        x0,
        dome.cy,
        z0,
        crownGreen[0],
        crownGreen[1],
        crownGreen[2],
        dome.cx,
        dome.cy + dome.peak,
        dome.cz,
        leafPale[0],
        leafPale[1],
        leafPale[2],
        x1,
        dome.cy,
        z1,
        crownGreen[0],
        crownGreen[1],
        crownGreen[2],
      );
      pushColoredTriangle(
        positions,
        colors,
        x1,
        dome.cy,
        z1,
        crownGreen[0],
        crownGreen[1],
        crownGreen[2],
        dome.cx,
        dome.cy - 0.05,
        dome.cz,
        barkGray[0],
        barkGray[1],
        barkGray[2],
        x0,
        dome.cy,
        z0,
        crownGreen[0],
        crownGreen[1],
        crownGreen[2],
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a composite low-poly Coastal Halophyte Estuary Shrub pivoted flush at y = 0:
 * (1) Knotted root mound, (2) Multi-tuft saltbush foliage pods, (3) Fresh lime tidal shoots.
 */
export function createEstuaryShrubGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const woodyBase: readonly [number, number, number] = [0.32, 0.25, 0.18];
  const shrubBody: readonly [number, number, number] = [0.22, 0.54, 0.30];
  const shootTip: readonly [number, number, number] = [0.44, 0.76, 0.36];

  const tufts = [
    { cx: 0, cz: 0, baseR: 0.36, peakY: 0.54, sides: 6 },
    { cx: 0.22, cz: 0.12, baseR: 0.24, peakY: 0.40, sides: 5 },
    { cx: -0.20, cz: 0.14, baseR: 0.23, peakY: 0.36, sides: 5 },
    { cx: 0.02, cz: -0.22, baseR: 0.25, peakY: 0.42, sides: 5 },
  ];

  for (let t = 0; t < tufts.length; t += 1) {
    const tuft = tufts[t];
    const collarY = 0.12;
    for (let i = 0; i < tuft.sides; i += 1) {
      const a0 = (i / tuft.sides) * Math.PI * 2;
      const a1 = ((i + 1) / tuft.sides) * Math.PI * 2;
      const bx0 = tuft.cx + Math.cos(a0) * (tuft.baseR * 0.65);
      const bz0 = tuft.cz + Math.sin(a0) * (tuft.baseR * 0.65);
      const bx1 = tuft.cx + Math.cos(a1) * (tuft.baseR * 0.65);
      const bz1 = tuft.cz + Math.sin(a1) * (tuft.baseR * 0.65);

      const mx0 = tuft.cx + Math.cos(a0) * tuft.baseR;
      const mz0 = tuft.cz + Math.sin(a0) * tuft.baseR;
      const mx1 = tuft.cx + Math.cos(a1) * tuft.baseR;
      const mz1 = tuft.cz + Math.sin(a1) * tuft.baseR;

      // Woody basal collar grounded at y = 0
      pushColoredTriangle(
        positions,
        colors,
        bx0,
        0,
        bz0,
        woodyBase[0],
        woodyBase[1],
        woodyBase[2],
        mx0,
        collarY,
        mz0,
        shrubBody[0],
        shrubBody[1],
        shrubBody[2],
        bx1,
        0,
        bz1,
        woodyBase[0],
        woodyBase[1],
        woodyBase[2],
      );
      pushColoredTriangle(
        positions,
        colors,
        bx1,
        0,
        bz1,
        woodyBase[0],
        woodyBase[1],
        woodyBase[2],
        mx0,
        collarY,
        mz0,
        shrubBody[0],
        shrubBody[1],
        shrubBody[2],
        mx1,
        collarY,
        mz1,
        shrubBody[0],
        shrubBody[1],
        shrubBody[2],
      );

      // Upper saltbush foliage cone
      pushColoredTriangle(
        positions,
        colors,
        mx0,
        collarY,
        mz0,
        shrubBody[0],
        shrubBody[1],
        shrubBody[2],
        tuft.cx,
        tuft.peakY,
        tuft.cz,
        shootTip[0],
        shootTip[1],
        shootTip[2],
        mx1,
        collarY,
        mz1,
        shrubBody[0],
        shrubBody[1],
        shrubBody[2],
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a clustered low-poly pneumatophore (breathing root) field geometry pivoted at y = 0.
 */
export function createPneumatophoreFieldGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const mudBase: readonly [number, number, number] = [0.25, 0.21, 0.16];
  const rootTip: readonly [number, number, number] = [0.44, 0.58, 0.34];

  const spikes = [
    { ox: 0, oz: 0, h: 0.38, r: 0.025 },
    { ox: 0.09, oz: 0.07, h: 0.29, r: 0.019 },
    { ox: -0.07, oz: 0.08, h: 0.33, r: 0.021 },
    { ox: 0.03, oz: -0.09, h: 0.26, r: 0.018 },
  ];

  for (let k = 0; k < spikes.length; k += 1) {
    const s = spikes[k];
    const sides = 4;
    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const x0 = s.ox + Math.cos(a0) * s.r;
      const z0 = s.oz + Math.sin(a0) * s.r;
      const x1 = s.ox + Math.cos(a1) * s.r;
      const z1 = s.oz + Math.sin(a1) * s.r;

      pushColoredTriangle(
        positions,
        colors,
        x0,
        0,
        z0,
        mudBase[0],
        mudBase[1],
        mudBase[2],
        s.ox,
        s.h,
        s.oz,
        rootTip[0],
        rootTip[1],
        rootTip[2],
        x1,
        0,
        z1,
        mudBase[0],
        mudBase[1],
        mudBase[2],
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a glowing phosphorescent estuary firefly mote geometry.
 */
export function createEstuaryMoteGeometry(): THREE.BufferGeometry {
  const geom = new THREE.OctahedronGeometry(0.068, 0);
  geom.computeBoundingSphere();
  return geom;
}

export const LivingMangroveEstuary3D: React.FC<LivingMangroveEstuary3DProps> = ({
  grid,
  flow,
  moisture,
  estuary,
  atmosphere,
  weather,
  geothermal,
  volcanism,
  crystalGeode,
  coralReef,
  stepSimulation = true,
  prefersReducedMotion = false,
  scaleMultiplier = 1,
}) => {
  const stiltMeshRef = useRef<THREE.InstancedMesh>(null);
  const avicenniaMeshRef = useRef<THREE.InstancedMesh>(null);
  const shrubMeshRef = useRef<THREE.InstancedMesh>(null);
  const pneumatophoreMeshRef = useRef<THREE.InstancedMesh>(null);
  const moteMeshRef = useRef<THREE.InstancedMesh>(null);
  const glowLightRef = useRef<THREE.PointLight>(null);
  const tintScratchRef = useRef<THREE.Color>(new THREE.Color());

  // Procedural geometries
  const stiltGeo = useMemo(() => createMangroveStiltTreeGeometry(), []);
  const avicenniaGeo = useMemo(() => createAvicenniaMangroveGeometry(), []);
  const shrubGeo = useMemo(() => createEstuaryShrubGeometry(), []);
  const pneumatophoreGeo = useMemo(() => createPneumatophoreFieldGeometry(), []);
  const moteGeo = useMemo(() => createEstuaryMoteGeometry(), []);

  // Shared PBR materials
  const treeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.04,
        flatShading: true,
      }),
    [],
  );

  const shrubMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.54,
        metalness: 0.03,
        flatShading: true,
      }),
    [],
  );

  const pneumatophoreMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  const moteMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#8fd4b6',
        transparent: true,
        opacity: 0.52,
        blending: THREE.NormalBlending,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance tints once on mount
  useEffect(() => {
    const tint = tintScratchRef.current;

    const stiltMesh = stiltMeshRef.current;
    if (stiltMesh) {
      for (let i = 0; i < MAX_LIVING_MANGROVE_TREES; i += 1) {
        tint.set(STILT_TINT_PALETTE[i % STILT_TINT_PALETTE.length]);
        stiltMesh.setColorAt(i, tint);
      }
      if (stiltMesh.instanceColor) stiltMesh.instanceColor.needsUpdate = true;
      stiltMesh.count = 0;
    }

    const avicenniaMesh = avicenniaMeshRef.current;
    if (avicenniaMesh) {
      for (let i = 0; i < MAX_LIVING_MANGROVE_TREES; i += 1) {
        tint.set(AVICENNIA_TINT_PALETTE[i % AVICENNIA_TINT_PALETTE.length]);
        avicenniaMesh.setColorAt(i, tint);
      }
      if (avicenniaMesh.instanceColor) avicenniaMesh.instanceColor.needsUpdate = true;
      avicenniaMesh.count = 0;
    }

    const shrubMesh = shrubMeshRef.current;
    if (shrubMesh) {
      for (let i = 0; i < MAX_LIVING_MANGROVE_TREES; i += 1) {
        tint.set(SHRUB_TINT_PALETTE[i % SHRUB_TINT_PALETTE.length]);
        shrubMesh.setColorAt(i, tint);
      }
      if (shrubMesh.instanceColor) shrubMesh.instanceColor.needsUpdate = true;
      shrubMesh.count = 0;
    }

    const pneumatophoreMesh = pneumatophoreMeshRef.current;
    if (pneumatophoreMesh) {
      for (let i = 0; i < MAX_LIVING_PNEUMATOPHORES; i += 1) {
        tint.set(PNEUMATOPHORE_TINT_PALETTE[i % PNEUMATOPHORE_TINT_PALETTE.length]);
        pneumatophoreMesh.setColorAt(i, tint);
      }
      if (pneumatophoreMesh.instanceColor) pneumatophoreMesh.instanceColor.needsUpdate = true;
      pneumatophoreMesh.count = 0;
    }

    const moteMesh = moteMeshRef.current;
    if (moteMesh) {
      for (let i = 0; i < MAX_LIVING_ESTUARY_MOTES; i += 1) {
        tint.set(MOTE_TINT_PALETTE[i % MOTE_TINT_PALETTE.length]);
        moteMesh.setColorAt(i, tint);
      }
      if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;
      moteMesh.count = 0;
    }
  }, [estuary]);

  // Explicit Three.js disposal of every geometry and material on unmount
  useEffect(() => {
    return () => {
      disposeLivingMangroveEstuaryResources([
        stiltGeo,
        avicenniaGeo,
        shrubGeo,
        pneumatophoreGeo,
        moteGeo,
        treeMat,
        shrubMat,
        pneumatophoreMat,
        moteMat,
      ]);
    };
  }, [
    stiltGeo,
    avicenniaGeo,
    shrubGeo,
    pneumatophoreGeo,
    moteGeo,
    treeMat,
    shrubMat,
    pneumatophoreMat,
    moteMat,
  ]);

  // Pre-allocated options ref to guarantee zero per-frame heap allocations inside useFrame
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    moisture: moisture ?? null,
    atmosphere: atmosphere ?? null,
    weather: weather ?? null,
    geothermal: geothermal ?? null,
    volcanism: volcanism ?? null,
    crystalGeode: crystalGeode ?? null,
    coralReef: coralReef ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.weather = weather ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.volcanism = volcanism ?? null;
  stepOptionsRef.current.crystalGeode = crystalGeode ?? null;
  stepOptionsRef.current.coralReef = coralReef ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const writeOptionsRef = useRef({
    prefersReducedMotion,
    scaleMultiplier,
  });
  writeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  writeOptionsRef.current.scaleMultiplier = scaleMultiplier;

  // Render loop with zero heap allocation
  useFrame((_, delta) => {
    if (!estuary) return;

    const stiltMesh = stiltMeshRef.current;
    const avicenniaMesh = avicenniaMeshRef.current;
    const shrubMesh = shrubMeshRef.current;
    const pneumatophoreMesh = pneumatophoreMeshRef.current;
    const moteMesh = moteMeshRef.current;
    const glowLight = glowLightRef.current;

    if (!estuary.enabled) {
      if (stiltMesh && stiltMesh.count !== 0) stiltMesh.count = 0;
      if (avicenniaMesh && avicenniaMesh.count !== 0) avicenniaMesh.count = 0;
      if (shrubMesh && shrubMesh.count !== 0) shrubMesh.count = 0;
      if (pneumatophoreMesh && pneumatophoreMesh.count !== 0) pneumatophoreMesh.count = 0;
      if (moteMesh && moteMesh.count !== 0) moteMesh.count = 0;
      if (glowLight && glowLight.intensity !== 0) glowLight.intensity = 0;
      return;
    }

    if (stepSimulation) {
      stepLivingMangroveEstuary(grid, estuary, delta, stepOptionsRef.current);
    }

    const writeOptions = writeOptionsRef.current;

    // 1. Stilt Mangrove trees (Rhizophora / چندل)
    if (stiltMesh) {
      const written = writeLivingMangroveTreeMatrices(
        grid,
        estuary,
        stiltMesh.instanceMatrix.array as Float32Array,
        MANGROVE_KIND_STILT,
        writeOptions,
      );
      stiltMesh.count = written;
      stiltMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Avicennia Mangrove trees (حرا)
    if (avicenniaMesh) {
      const written = writeLivingMangroveTreeMatrices(
        grid,
        estuary,
        avicenniaMesh.instanceMatrix.array as Float32Array,
        MANGROVE_KIND_AVICENNIA,
        writeOptions,
      );
      avicenniaMesh.count = written;
      avicenniaMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Coastal Halophyte Estuary Shrubs (بوته‌های شورپسند)
    if (shrubMesh) {
      const written = writeLivingMangroveTreeMatrices(
        grid,
        estuary,
        shrubMesh.instanceMatrix.array as Float32Array,
        MANGROVE_KIND_ESTUARY_SHRUB,
        writeOptions,
      );
      shrubMesh.count = written;
      shrubMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Pneumatophores (breathing roots)
    if (pneumatophoreMesh) {
      const written = writeLivingPneumatophoreMatrices(
        grid,
        estuary,
        pneumatophoreMesh.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      pneumatophoreMesh.count = written;
      pneumatophoreMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Phosphorescent Estuary Motes
    if (moteMesh) {
      const written = writeLivingEstuaryMoteMatrices(
        estuary,
        moteMesh.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      moteMesh.count = written;
      moteMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Subtle wetland firefly point light
    if (glowLight) {
      if (estuary.activeTreeCount <= 0 || estuary.estuaryGlow01 <= 0.05) {
        glowLight.intensity = 0;
      } else {
        glowLight.position.set(
          estuary.estuaryWorldX,
          estuary.estuaryWorldY,
          estuary.estuaryWorldZ,
        );
        const pulse = prefersReducedMotion
          ? 1
          : 0.9 + Math.sin(estuary.elapsedSimTime * 2.1) * 0.1;
        glowLight.intensity = estuary.estuaryGlow01 * 2.1 * pulse;
      }
    }
  });

  return (
    <group name="living-mangrove-estuary-root">
      <pointLight
        ref={glowLightRef}
        color="#6ee7b7"
        intensity={0}
        distance={14}
        decay={2}
      />
      <instancedMesh
        ref={stiltMeshRef}
        args={[stiltGeo, treeMat, MAX_LIVING_MANGROVE_TREES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={avicenniaMeshRef}
        args={[avicenniaGeo, treeMat, MAX_LIVING_MANGROVE_TREES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={shrubMeshRef}
        args={[shrubGeo, shrubMat, MAX_LIVING_MANGROVE_TREES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={pneumatophoreMeshRef}
        args={[pneumatophoreGeo, pneumatophoreMat, MAX_LIVING_PNEUMATOPHORES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={moteMeshRef}
        args={[moteGeo, moteMat, MAX_LIVING_ESTUARY_MOTES]}
        frustumCulled={false}
      />
    </group>
  );
};

export default LivingMangroveEstuary3D;
