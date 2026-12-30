import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import type { LivingHydraulicErosionState } from '../utils/livingHydraulicErosionEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingAeolianWindState } from '../utils/livingAeolianWindEngine';
import type { LivingWeatherCloudsState } from '../utils/livingWeatherCloudsEngine';
import type { LivingTectonicVolcanismState } from '../utils/livingTectonicVolcanismEngine';
import {
  disposeLivingGlacierIcefieldResources,
  GLACIER_KIND_PENITENTE,
  GLACIER_KIND_SERAC,
  GLACIER_KIND_SHELF,
  type LivingGlacierIcefieldState,
  MAX_LIVING_GLACIER_FORMATIONS,
  MAX_LIVING_MORAINE_RIDGES,
  MAX_LIVING_SPINDRIFT_MOTES,
  stepLivingGlacierIcefield,
  writeLivingGlacierFormationMatrices,
  writeLivingMoraineRidgeMatrices,
  writeLivingSpindriftMoteMatrices,
} from '../utils/livingGlacierIcefieldEngine';

export interface LivingGlacierIcefield3DProps {
  grid: LivingTerrainGrid;
  glacier: LivingGlacierIcefieldState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  atmosphere?: LivingAtmosphereState;
  snow?: LivingSnowAccumulationState;
  erosion?: LivingHydraulicErosionState;
  geothermal?: LivingGeothermalVentsState;
  aeolian?: LivingAeolianWindState;
  weather?: LivingWeatherCloudsState;
  volcanism?: LivingTectonicVolcanismState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const SERAC_TINT_PALETTE = ['#e0f7ff', '#ccf2fe', '#eefbff', '#bae6fd'] as const;
const SHELF_TINT_PALETTE = ['#d6f3ff', '#c7ecfc', '#e8f9ff', '#b9e5fb'] as const;
const PENITENTE_TINT_PALETTE = ['#ecfeff', '#d8f6ff', '#f3fcff', '#c9effd'] as const;
const MORAINE_TINT_PALETTE = ['#94a3b8', '#7c8b9e', '#a1aebd', '#6f7e90'] as const;
const SPINDRIFT_TINT_PALETTE = ['#e0f2fe', '#bae6fd', '#f0f9ff', '#a5f3fc'] as const;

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
 * Builds a composite 3-part low-poly Glacial Serac Spire pivoted flush at y = 0:
 * (1) Broad deep-aqua crevasse pedestal, (2) Angled faceted glacial ice tower, (3) Crystalline frost ridge crown.
 */
export function createGlacierSeracGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const crevasseDeep: readonly [number, number, number] = [0.22, 0.58, 0.78];
  const iceMid: readonly [number, number, number] = [0.54, 0.84, 0.96];
  const frostCrest: readonly [number, number, number] = [0.91, 0.97, 1.0];

  // Part 1: Broad hexagonal basal ice plinth grounded at y = 0
  const baseSides = 6;
  const baseR = 0.44;
  const plinthTopR = 0.34;
  const plinthH = 0.34;

  for (let i = 0; i < baseSides; i += 1) {
    const a0 = (i / baseSides) * Math.PI * 2;
    const a1 = ((i + 1) / baseSides) * Math.PI * 2;
    const bx0 = Math.cos(a0) * baseR;
    const bz0 = Math.sin(a0) * baseR;
    const bx1 = Math.cos(a1) * baseR;
    const bz1 = Math.sin(a1) * baseR;
    const tx0 = Math.cos(a0) * plinthTopR;
    const tz0 = Math.sin(a0) * plinthTopR;
    const tx1 = Math.cos(a1) * plinthTopR;
    const tz1 = Math.sin(a1) * plinthTopR;

    pushColoredTriangle(
      positions,
      colors,
      bx0,
      0,
      bz0,
      crevasseDeep[0],
      crevasseDeep[1],
      crevasseDeep[2],
      tx0,
      plinthH,
      tz0,
      iceMid[0],
      iceMid[1],
      iceMid[2],
      bx1,
      0,
      bz1,
      crevasseDeep[0],
      crevasseDeep[1],
      crevasseDeep[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      bx1,
      0,
      bz1,
      crevasseDeep[0],
      crevasseDeep[1],
      crevasseDeep[2],
      tx0,
      plinthH,
      tz0,
      iceMid[0],
      iceMid[1],
      iceMid[2],
      tx1,
      plinthH,
      tz1,
      iceMid[0],
      iceMid[1],
      iceMid[2],
    );
  }

  // Part 2 & 3: Main leaning serac spire + secondary companion ice shard
  const spires = [
    { cx: 0.02, cz: 0.01, baseY: plinthH, peakX: 0.08, peakY: 1.28, peakZ: -0.04, r: 0.32, sides: 5 },
    { cx: -0.22, cz: 0.14, baseY: plinthH * 0.72, peakX: -0.28, peakY: 0.86, peakZ: 0.18, r: 0.21, sides: 4 },
    { cx: 0.20, cz: -0.15, baseY: plinthH * 0.65, peakX: 0.25, peakY: 0.78, peakZ: -0.20, r: 0.19, sides: 4 },
  ];

  for (let s = 0; s < spires.length; s += 1) {
    const sp = spires[s];
    for (let i = 0; i < sp.sides; i += 1) {
      const a0 = (i / sp.sides) * Math.PI * 2;
      const a1 = ((i + 1) / sp.sides) * Math.PI * 2;
      const x0 = sp.cx + Math.cos(a0) * sp.r;
      const z0 = sp.cz + Math.sin(a0) * sp.r;
      const x1 = sp.cx + Math.cos(a1) * sp.r;
      const z1 = sp.cz + Math.sin(a1) * sp.r;

      pushColoredTriangle(
        positions,
        colors,
        x0,
        sp.baseY,
        z0,
        iceMid[0],
        iceMid[1],
        iceMid[2],
        sp.peakX,
        sp.peakY,
        sp.peakZ,
        frostCrest[0],
        frostCrest[1],
        frostCrest[2],
        x1,
        sp.baseY,
        z1,
        iceMid[0],
        iceMid[1],
        iceMid[2],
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
 * Builds a composite 3-part low-poly Tabular Glacial Ice Shelf pivoted flush at y = 0:
 * (1) Undercut aqua basal skirt, (2) Fractured striated ice wall slabs, (3) Snow-crusted stepped plateau cap.
 */
export function createGlacierIceShelfGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const aquaBase: readonly [number, number, number] = [0.24, 0.62, 0.80];
  const glacialWall: readonly [number, number, number] = [0.58, 0.86, 0.96];
  const snowCap: readonly [number, number, number] = [0.93, 0.98, 1.0];

  const sides = 7;
  const footR = 0.52;
  const wallR = 0.58;
  const topR = 0.46;
  const undercutY = 0.18;
  const deckY = 0.62;
  const crownY = 0.74;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const jitter0 = 1 + ((i % 2 === 0 ? 1 : -1) * 0.08);
    const jitter1 = 1 + ((((i + 1) % 2) === 0 ? 1 : -1) * 0.08);

    const fx0 = Math.cos(a0) * footR * jitter0;
    const fz0 = Math.sin(a0) * footR * jitter0;
    const fx1 = Math.cos(a1) * footR * jitter1;
    const fz1 = Math.sin(a1) * footR * jitter1;

    const wx0 = Math.cos(a0) * wallR * jitter0;
    const wz0 = Math.sin(a0) * wallR * jitter0;
    const wx1 = Math.cos(a1) * wallR * jitter1;
    const wz1 = Math.sin(a1) * wallR * jitter1;

    const tx0 = Math.cos(a0) * topR * jitter0;
    const tz0 = Math.sin(a0) * topR * jitter0;
    const tx1 = Math.cos(a1) * topR * jitter1;
    const tz1 = Math.sin(a1) * topR * jitter1;

    // Part 1: Undercut aqua basal skirt grounded at y = 0
    pushColoredTriangle(
      positions,
      colors,
      fx0,
      0,
      fz0,
      aquaBase[0],
      aquaBase[1],
      aquaBase[2],
      wx0,
      undercutY,
      wz0,
      glacialWall[0],
      glacialWall[1],
      glacialWall[2],
      fx1,
      0,
      fz1,
      aquaBase[0],
      aquaBase[1],
      aquaBase[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      fx1,
      0,
      fz1,
      aquaBase[0],
      aquaBase[1],
      aquaBase[2],
      wx0,
      undercutY,
      wz0,
      glacialWall[0],
      glacialWall[1],
      glacialWall[2],
      wx1,
      undercutY,
      wz1,
      glacialWall[0],
      glacialWall[1],
      glacialWall[2],
    );

    // Part 2: Striated vertical glacial wall slabs
    pushColoredTriangle(
      positions,
      colors,
      wx0,
      undercutY,
      wz0,
      glacialWall[0],
      glacialWall[1],
      glacialWall[2],
      tx0,
      deckY,
      tz0,
      snowCap[0],
      snowCap[1],
      snowCap[2],
      wx1,
      undercutY,
      wz1,
      glacialWall[0],
      glacialWall[1],
      glacialWall[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      wx1,
      undercutY,
      wz1,
      glacialWall[0],
      glacialWall[1],
      glacialWall[2],
      tx0,
      deckY,
      tz0,
      snowCap[0],
      snowCap[1],
      snowCap[2],
      tx1,
      deckY,
      tz1,
      snowCap[0],
      snowCap[1],
      snowCap[2],
    );

    // Part 3: Gently crowned snow-crusted tabletop cap
    pushColoredTriangle(
      positions,
      colors,
      tx0,
      deckY,
      tz0,
      snowCap[0],
      snowCap[1],
      snowCap[2],
      0,
      crownY,
      0,
      snowCap[0],
      snowCap[1],
      snowCap[2],
      tx1,
      deckY,
      tz1,
      snowCap[0],
      snowCap[1],
      snowCap[2],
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
 * Builds a composite low-poly Penitente / Alpine Frost Pinnacle Cluster pivoted flush at y = 0:
 * (1) Packed firn snow mound, (2) 5 angled sun-sculpted glacial ice blades leaning cleanly upward.
 */
export function createGlacierPenitenteGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const firnBase: readonly [number, number, number] = [0.68, 0.87, 0.95];
  const bladeCyan: readonly [number, number, number] = [0.46, 0.80, 0.94];
  const bladeTip: readonly [number, number, number] = [0.95, 0.99, 1.0];

  // Part 1: Packed firn basal cushion grounded at y = 0
  const cushionSides = 6;
  const cushionR = 0.42;
  const cushionY = 0.14;
  for (let i = 0; i < cushionSides; i += 1) {
    const a0 = (i / cushionSides) * Math.PI * 2;
    const a1 = ((i + 1) / cushionSides) * Math.PI * 2;
    pushColoredTriangle(
      positions,
      colors,
      Math.cos(a0) * cushionR,
      0,
      Math.sin(a0) * cushionR,
      firnBase[0],
      firnBase[1],
      firnBase[2],
      0,
      cushionY,
      0,
      bladeTip[0],
      bladeTip[1],
      bladeTip[2],
      Math.cos(a1) * cushionR,
      0,
      Math.sin(a1) * cushionR,
      firnBase[0],
      firnBase[1],
      firnBase[2],
    );
  }

  // Part 2 & 3: 5 lean-angled penitente ice blades
  const blades = [
    { ox: 0, oz: 0, leanX: 0.08, leanZ: 0.03, r: 0.11, h: 0.96 },
    { ox: 0.18, oz: 0.10, leanX: 0.10, leanZ: 0.04, r: 0.085, h: 0.74 },
    { ox: -0.17, oz: 0.11, leanX: 0.06, leanZ: 0.05, r: 0.08, h: 0.68 },
    { ox: 0.12, oz: -0.18, leanX: 0.09, leanZ: 0.01, r: 0.075, h: 0.64 },
    { ox: -0.15, oz: -0.14, leanX: 0.05, leanZ: 0.02, r: 0.085, h: 0.72 },
  ];

  for (let b = 0; b < blades.length; b += 1) {
    const blade = blades[b];
    const sides = 4;
    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const x0 = blade.ox + Math.cos(a0) * blade.r;
      const z0 = blade.oz + Math.sin(a0) * blade.r;
      const x1 = blade.ox + Math.cos(a1) * blade.r;
      const z1 = blade.oz + Math.sin(a1) * blade.r;

      pushColoredTriangle(
        positions,
        colors,
        x0,
        0.04,
        z0,
        bladeCyan[0],
        bladeCyan[1],
        bladeCyan[2],
        blade.ox + blade.leanX,
        blade.h,
        blade.oz + blade.leanZ,
        bladeTip[0],
        bladeTip[1],
        bladeTip[2],
        x1,
        0.04,
        z1,
        bladeCyan[0],
        bladeCyan[1],
        bladeCyan[2],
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
 * Builds a composite multi-rock Terminal Moraine Ridge cluster pivoted flush at y = 0:
 * (1) Striated dark slate erratic boulder, (2) Companion frost-dusted glacial till stones.
 */
export function createGlacierMoraineRidgeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const slateBase: readonly [number, number, number] = [0.24, 0.28, 0.33];
  const tillMid: readonly [number, number, number] = [0.38, 0.43, 0.49];
  const frostDust: readonly [number, number, number] = [0.76, 0.85, 0.91];

  const rocks = [
    { cx: 0, cz: 0, r: 0.30, h: 0.34, sides: 5 },
    { cx: 0.22, cz: 0.12, r: 0.19, h: 0.22, sides: 5 },
    { cx: -0.20, cz: 0.10, r: 0.17, h: 0.20, sides: 4 },
    { cx: 0.05, cz: -0.21, r: 0.16, h: 0.18, sides: 4 },
  ];

  for (let k = 0; k < rocks.length; k += 1) {
    const rock = rocks[k];
    const midY = rock.h * 0.56;
    const midR = rock.r * 0.84;

    for (let i = 0; i < rock.sides; i += 1) {
      const a0 = (i / rock.sides) * Math.PI * 2;
      const a1 = ((i + 1) / rock.sides) * Math.PI * 2;

      const bx0 = rock.cx + Math.cos(a0) * rock.r;
      const bz0 = rock.cz + Math.sin(a0) * rock.r;
      const bx1 = rock.cx + Math.cos(a1) * rock.r;
      const bz1 = rock.cz + Math.sin(a1) * rock.r;

      const mx0 = rock.cx + Math.cos(a0 + 0.2) * midR;
      const mz0 = rock.cz + Math.sin(a0 + 0.2) * midR;
      const mx1 = rock.cx + Math.cos(a1 + 0.2) * midR;
      const mz1 = rock.cz + Math.sin(a1 + 0.2) * midR;

      pushColoredTriangle(
        positions,
        colors,
        bx0,
        0,
        bz0,
        slateBase[0],
        slateBase[1],
        slateBase[2],
        mx0,
        midY,
        mz0,
        tillMid[0],
        tillMid[1],
        tillMid[2],
        bx1,
        0,
        bz1,
        slateBase[0],
        slateBase[1],
        slateBase[2],
      );
      pushColoredTriangle(
        positions,
        colors,
        bx1,
        0,
        bz1,
        slateBase[0],
        slateBase[1],
        slateBase[2],
        mx0,
        midY,
        mz0,
        tillMid[0],
        tillMid[1],
        tillMid[2],
        mx1,
        midY,
        mz1,
        tillMid[0],
        tillMid[1],
        tillMid[2],
      );
      pushColoredTriangle(
        positions,
        colors,
        mx0,
        midY,
        mz0,
        tillMid[0],
        tillMid[1],
        tillMid[2],
        rock.cx,
        rock.h,
        rock.cz,
        frostDust[0],
        frostDust[1],
        frostDust[2],
        mx1,
        midY,
        mz1,
        tillMid[0],
        tillMid[1],
        tillMid[2],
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
 * Builds a crystalline octahedral alpine spindrift mote geometry.
 */
export function createSpindriftMoteGeometry(): THREE.BufferGeometry {
  const geom = new THREE.OctahedronGeometry(0.064, 0);
  geom.computeBoundingSphere();
  return geom;
}

export const LivingGlacierIcefield3D: React.FC<LivingGlacierIcefield3DProps> = ({
  grid,
  glacier,
  flow,
  moisture,
  atmosphere,
  snow,
  erosion,
  geothermal,
  aeolian,
  weather,
  volcanism,
  stepSimulation = true,
  prefersReducedMotion = false,
}) => {
  const seracMeshRef = useRef<THREE.InstancedMesh>(null);
  const shelfMeshRef = useRef<THREE.InstancedMesh>(null);
  const penitenteMeshRef = useRef<THREE.InstancedMesh>(null);
  const moraineMeshRef = useRef<THREE.InstancedMesh>(null);
  const moteMeshRef = useRef<THREE.InstancedMesh>(null);
  const iceGlowLightRef = useRef<THREE.PointLight>(null);
  const tintScratchRef = useRef<THREE.Color>(new THREE.Color());

  // Procedural low-poly composite geometries
  const seracGeo = useMemo(() => createGlacierSeracGeometry(), []);
  const shelfGeo = useMemo(() => createGlacierIceShelfGeometry(), []);
  const penitenteGeo = useMemo(() => createGlacierPenitenteGeometry(), []);
  const moraineGeo = useMemo(() => createGlacierMoraineRidgeGeometry(), []);
  const moteGeo = useMemo(() => createSpindriftMoteGeometry(), []);

  // Shared PBR materials with clear roughness/metalness contrast between crystalline ice and slate moraine
  const iceMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.24,
        metalness: 0.14,
        flatShading: true,
      }),
    [],
  );

  const penitenteMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.08,
        flatShading: true,
      }),
    [],
  );

  const moraineMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.04,
        flatShading: true,
      }),
    [],
  );

  const moteMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#c8e4f0',
        transparent: true,
        opacity: 0.56,
        blending: THREE.NormalBlending,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance tints once on mount
  useEffect(() => {
    const tint = tintScratchRef.current;

    const seracMesh = seracMeshRef.current;
    if (seracMesh) {
      for (let i = 0; i < MAX_LIVING_GLACIER_FORMATIONS; i += 1) {
        tint.set(SERAC_TINT_PALETTE[i % SERAC_TINT_PALETTE.length]);
        seracMesh.setColorAt(i, tint);
      }
      if (seracMesh.instanceColor) seracMesh.instanceColor.needsUpdate = true;
      seracMesh.count = 0;
    }

    const shelfMesh = shelfMeshRef.current;
    if (shelfMesh) {
      for (let i = 0; i < MAX_LIVING_GLACIER_FORMATIONS; i += 1) {
        tint.set(SHELF_TINT_PALETTE[i % SHELF_TINT_PALETTE.length]);
        shelfMesh.setColorAt(i, tint);
      }
      if (shelfMesh.instanceColor) shelfMesh.instanceColor.needsUpdate = true;
      shelfMesh.count = 0;
    }

    const penitenteMesh = penitenteMeshRef.current;
    if (penitenteMesh) {
      for (let i = 0; i < MAX_LIVING_GLACIER_FORMATIONS; i += 1) {
        tint.set(PENITENTE_TINT_PALETTE[i % PENITENTE_TINT_PALETTE.length]);
        penitenteMesh.setColorAt(i, tint);
      }
      if (penitenteMesh.instanceColor) penitenteMesh.instanceColor.needsUpdate = true;
      penitenteMesh.count = 0;
    }

    const moraineMesh = moraineMeshRef.current;
    if (moraineMesh) {
      for (let i = 0; i < MAX_LIVING_MORAINE_RIDGES; i += 1) {
        tint.set(MORAINE_TINT_PALETTE[i % MORAINE_TINT_PALETTE.length]);
        moraineMesh.setColorAt(i, tint);
      }
      if (moraineMesh.instanceColor) moraineMesh.instanceColor.needsUpdate = true;
      moraineMesh.count = 0;
    }

    const moteMesh = moteMeshRef.current;
    if (moteMesh) {
      for (let i = 0; i < MAX_LIVING_SPINDRIFT_MOTES; i += 1) {
        tint.set(SPINDRIFT_TINT_PALETTE[i % SPINDRIFT_TINT_PALETTE.length]);
        moteMesh.setColorAt(i, tint);
      }
      if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;
      moteMesh.count = 0;
    }
  }, [glacier]);

  // Explicit Three.js disposal of every geometry and material on unmount
  useEffect(() => {
    return () => {
      disposeLivingGlacierIcefieldResources([
        seracGeo,
        shelfGeo,
        penitenteGeo,
        moraineGeo,
        moteGeo,
        iceMat,
        penitenteMat,
        moraineMat,
        moteMat,
      ]);
    };
  }, [
    seracGeo,
    shelfGeo,
    penitenteGeo,
    moraineGeo,
    moteGeo,
    iceMat,
    penitenteMat,
    moraineMat,
    moteMat,
  ]);

  // Pre-allocated options ref to guarantee zero per-frame heap allocations inside useFrame
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    moisture: moisture ?? null,
    atmosphere: atmosphere ?? null,
    snow: snow ?? null,
    erosion: erosion ?? null,
    geothermal: geothermal ?? null,
    aeolian: aeolian ?? null,
    weather: weather ?? null,
    volcanism: volcanism ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.erosion = erosion ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.aeolian = aeolian ?? null;
  stepOptionsRef.current.weather = weather ?? null;
  stepOptionsRef.current.volcanism = volcanism ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  // Render loop with zero heap allocation
  useFrame((_, delta) => {
    if (!glacier) return;

    const seracMesh = seracMeshRef.current;
    const shelfMesh = shelfMeshRef.current;
    const penitenteMesh = penitenteMeshRef.current;
    const moraineMesh = moraineMeshRef.current;
    const moteMesh = moteMeshRef.current;
    const glowLight = iceGlowLightRef.current;

    if (!glacier.enabled) {
      if (seracMesh && seracMesh.count !== 0) seracMesh.count = 0;
      if (shelfMesh && shelfMesh.count !== 0) shelfMesh.count = 0;
      if (penitenteMesh && penitenteMesh.count !== 0) penitenteMesh.count = 0;
      if (moraineMesh && moraineMesh.count !== 0) moraineMesh.count = 0;
      if (moteMesh && moteMesh.count !== 0) moteMesh.count = 0;
      if (glowLight && glowLight.intensity !== 0) glowLight.intensity = 0;
      return;
    }

    if (stepSimulation) {
      stepLivingGlacierIcefield(grid, glacier, delta, stepOptionsRef.current);
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    // 1. Serac Spires
    if (seracMesh) {
      const written = writeLivingGlacierFormationMatrices(
        grid,
        glacier,
        seracMesh.instanceMatrix.array as Float32Array,
        GLACIER_KIND_SERAC,
        writeOptions,
      );
      seracMesh.count = written;
      seracMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Tabular Ice Shelves
    if (shelfMesh) {
      const written = writeLivingGlacierFormationMatrices(
        grid,
        glacier,
        shelfMesh.instanceMatrix.array as Float32Array,
        GLACIER_KIND_SHELF,
        writeOptions,
      );
      shelfMesh.count = written;
      shelfMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Penitente Frost Pinnacles
    if (penitenteMesh) {
      const written = writeLivingGlacierFormationMatrices(
        grid,
        glacier,
        penitenteMesh.instanceMatrix.array as Float32Array,
        GLACIER_KIND_PENITENTE,
        writeOptions,
      );
      penitenteMesh.count = written;
      penitenteMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Terminal & Lateral Moraine Ridges
    if (moraineMesh) {
      const written = writeLivingMoraineRidgeMatrices(
        grid,
        glacier,
        moraineMesh.instanceMatrix.array as Float32Array,
      );
      moraineMesh.count = written;
      moraineMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Alpine Spindrift Ice-Crystal Motes
    if (moteMesh) {
      const written = writeLivingSpindriftMoteMatrices(
        glacier,
        moteMesh.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      moteMesh.count = written;
      moteMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Subtle glacial crevasse bounce light
    if (glowLight) {
      if (glacier.activeFormationCount <= 0 || glacier.iceGlow01 <= 0.05) {
        glowLight.intensity = 0;
      } else {
        glowLight.position.set(
          glacier.glacierWorldX,
          glacier.glacierWorldY,
          glacier.glacierWorldZ,
        );
        const shimmer = prefersReducedMotion
          ? 1
          : 0.92 + Math.sin(glacier.elapsedSimTime * 1.65) * 0.08;
        glowLight.intensity = glacier.iceGlow01 * 2.2 * shimmer;
      }
    }
  });

  return (
    <group name="living-glacier-icefield-root">
      <pointLight
        ref={iceGlowLightRef}
        color="#7dd3fc"
        intensity={0}
        distance={15}
        decay={2}
      />
      <instancedMesh
        ref={seracMeshRef}
        args={[seracGeo, iceMat, MAX_LIVING_GLACIER_FORMATIONS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={shelfMeshRef}
        args={[shelfGeo, iceMat, MAX_LIVING_GLACIER_FORMATIONS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={penitenteMeshRef}
        args={[penitenteGeo, penitenteMat, MAX_LIVING_GLACIER_FORMATIONS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={moraineMeshRef}
        args={[moraineGeo, moraineMat, MAX_LIVING_MORAINE_RIDGES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={moteMeshRef}
        args={[moteGeo, moteMat, MAX_LIVING_SPINDRIFT_MOTES]}
        frustumCulled={false}
      />
    </group>
  );
};

export default LivingGlacierIcefield3D;
