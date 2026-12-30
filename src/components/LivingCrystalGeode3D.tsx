import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingHydraulicErosionState } from '../utils/livingHydraulicErosionEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingStormAuroraState } from '../utils/livingStormAuroraEngine';
import type { LivingTectonicVolcanismState } from '../utils/livingTectonicVolcanismEngine';
import {
  CRYSTAL_KIND_AMETHYST,
  CRYSTAL_KIND_TURQUOISE,
  disposeLivingCrystalGeodeResources,
  type LivingCrystalGeodeState,
  MAX_LIVING_CRYSTAL_CLUSTERS,
  MAX_LIVING_CRYSTAL_MOTES,
  MAX_LIVING_GEODE_BOWLS,
  stepLivingCrystalGeodes,
  writeLivingCrystalClusterMatrices,
  writeLivingCrystalMoteMatrices,
  writeLivingGeodeBowlMatrices,
} from '../utils/livingCrystalGeodeEngine';

export interface LivingCrystalGeode3DProps {
  grid: LivingTerrainGrid;
  crystalGeode: LivingCrystalGeodeState;
  moisture?: LivingSoilMoistureState;
  atmosphere?: LivingAtmosphereState;
  erosion?: LivingHydraulicErosionState;
  geothermal?: LivingGeothermalVentsState;
  stormAurora?: LivingStormAuroraState;
  volcanism?: LivingTectonicVolcanismState;
  stepSimulation?: boolean;
  enabled?: boolean;
  prefersReducedMotion?: boolean;
  scaleMultiplier?: number;
}

const AMETHYST_TINT_PALETTE = ['#9b7ec4', '#8669b3', '#b39cd4', '#7b78b8'] as const;
const TURQUOISE_TINT_PALETTE = ['#4f9ea8', '#68b0b6', '#568ea6', '#4a8e9c'] as const;
const QUARTZ_TINT_PALETTE = ['#cfa86b', '#c48d9a', '#d9be8a', '#ba867c'] as const;

const GEODE_TINT_PALETTE = ['#d6d3d1', '#c7c2bd', '#e7e5e4', '#cbd5e1'] as const;
const MOTE_TINT_PALETTE = ['#bfa8db', '#7cb8be', '#d4bc8c', '#8eaed1'] as const;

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

function appendHexCrystalSpire(
  positions: number[],
  colors: number[],
  baseX: number,
  baseY: number,
  baseZ: number,
  tiltX: number,
  tiltZ: number,
  radius: number,
  shaftHeight: number,
  tipHeight: number,
  baseRgb: readonly [number, number, number],
  midRgb: readonly [number, number, number],
  tipRgb: readonly [number, number, number],
): void {
  const sides = 6;
  const totalHeight = shaftHeight + tipHeight;
  const tipOffsetX = Math.sin(tiltZ) * totalHeight;
  const tipOffsetZ = Math.sin(tiltX) * totalHeight;
  const midOffsetX = Math.sin(tiltZ) * shaftHeight;
  const midOffsetZ = Math.sin(tiltX) * shaftHeight;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const bx0 = baseX + Math.cos(a0) * radius;
    const bz0 = baseZ + Math.sin(a0) * radius;
    const bx1 = baseX + Math.cos(a1) * radius;
    const bz1 = baseZ + Math.sin(a1) * radius;

    const mx0 = baseX + midOffsetX + Math.cos(a0) * radius * 0.82;
    const my = baseY + shaftHeight;
    const mz0 = baseZ + midOffsetZ + Math.sin(a0) * radius * 0.82;
    const mx1 = baseX + midOffsetX + Math.cos(a1) * radius * 0.82;
    const mz1 = baseZ + midOffsetZ + Math.sin(a1) * radius * 0.82;

    const tx = baseX + tipOffsetX;
    const ty = baseY + totalHeight;
    const tz = baseZ + tipOffsetZ;

    // Prism side wall
    pushColoredTriangle(
      positions,
      colors,
      bx0,
      baseY,
      bz0,
      baseRgb[0],
      baseRgb[1],
      baseRgb[2],
      mx0,
      my,
      mz0,
      midRgb[0],
      midRgb[1],
      midRgb[2],
      bx1,
      baseY,
      bz1,
      baseRgb[0],
      baseRgb[1],
      baseRgb[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      bx1,
      baseY,
      bz1,
      baseRgb[0],
      baseRgb[1],
      baseRgb[2],
      mx0,
      my,
      mz0,
      midRgb[0],
      midRgb[1],
      midRgb[2],
      mx1,
      my,
      mz1,
      midRgb[0],
      midRgb[1],
      midRgb[2],
    );

    // Faceted pyramidal termination cap
    pushColoredTriangle(
      positions,
      colors,
      mx0,
      my,
      mz0,
      midRgb[0],
      midRgb[1],
      midRgb[2],
      tx,
      ty,
      tz,
      tipRgb[0],
      tipRgb[1],
      tipRgb[2],
      mx1,
      my,
      mz1,
      midRgb[0],
      midRgb[1],
      midRgb[2],
    );
  }
}

/**
 * Builds a composite 3-part low-poly crystalline cluster pivoted flush at y >= 0:
 * (1) Dark basaltic mineral matrix plinth, (2) Central hexagonal crystal spire +
 * 4 outward-leaning satellite shards, (3) Bright pyramidal terminations.
 */
export function createCrystalSpireClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const matrixDark: readonly [number, number, number] = [0.22, 0.24, 0.28];
  const matrixTop: readonly [number, number, number] = [0.34, 0.38, 0.44];
  const crystalBase: readonly [number, number, number] = [0.58, 0.62, 0.72];
  const crystalMid: readonly [number, number, number] = [0.85, 0.88, 0.96];
  const crystalTip: readonly [number, number, number] = [1.0, 0.99, 1.0];

  // Part 1: Faceted mineral matrix base plinth
  const plinthSides = 7;
  const plinthR = 0.62;
  const plinthTopR = 0.42;
  const plinthH = 0.22;
  for (let i = 0; i < plinthSides; i += 1) {
    const a0 = (i / plinthSides) * Math.PI * 2;
    const a1 = ((i + 1) / plinthSides) * Math.PI * 2;
    const j0 = 0.9 + 0.14 * Math.sin(a0 * 3);
    const j1 = 0.9 + 0.14 * Math.sin(a1 * 3);
    const ox0 = Math.cos(a0) * plinthR * j0;
    const oz0 = Math.sin(a0) * plinthR * j0;
    const ox1 = Math.cos(a1) * plinthR * j1;
    const oz1 = Math.sin(a1) * plinthR * j1;
    const tx0 = Math.cos(a0) * plinthTopR * j0;
    const tz0 = Math.sin(a0) * plinthTopR * j0;
    const tx1 = Math.cos(a1) * plinthTopR * j1;
    const tz1 = Math.sin(a1) * plinthTopR * j1;

    pushColoredTriangle(
      positions,
      colors,
      ox0,
      0,
      oz0,
      matrixDark[0],
      matrixDark[1],
      matrixDark[2],
      tx0,
      plinthH,
      tz0,
      matrixTop[0],
      matrixTop[1],
      matrixTop[2],
      ox1,
      0,
      oz1,
      matrixDark[0],
      matrixDark[1],
      matrixDark[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      ox1,
      0,
      oz1,
      matrixDark[0],
      matrixDark[1],
      matrixDark[2],
      tx0,
      plinthH,
      tz0,
      matrixTop[0],
      matrixTop[1],
      matrixTop[2],
      tx1,
      plinthH,
      tz1,
      matrixTop[0],
      matrixTop[1],
      matrixTop[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      tx0,
      plinthH,
      tz0,
      matrixTop[0],
      matrixTop[1],
      matrixTop[2],
      0,
      plinthH + 0.04,
      0,
      matrixTop[0],
      matrixTop[1],
      matrixTop[2],
      tx1,
      plinthH,
      tz1,
      matrixTop[0],
      matrixTop[1],
      matrixTop[2],
    );
  }

  // Part 2 & 3: Central primary crystal spire + 4 angled satellite shards
  appendHexCrystalSpire(
    positions,
    colors,
    0,
    0.16,
    0,
    0.04,
    -0.03,
    0.2,
    0.72,
    0.34,
    crystalBase,
    crystalMid,
    crystalTip,
  );
  appendHexCrystalSpire(
    positions,
    colors,
    0.24,
    0.12,
    0.12,
    0.22,
    0.32,
    0.13,
    0.46,
    0.22,
    crystalBase,
    crystalMid,
    crystalTip,
  );
  appendHexCrystalSpire(
    positions,
    colors,
    -0.22,
    0.12,
    0.16,
    0.26,
    -0.28,
    0.12,
    0.42,
    0.2,
    crystalBase,
    crystalMid,
    crystalTip,
  );
  appendHexCrystalSpire(
    positions,
    colors,
    0.14,
    0.1,
    -0.24,
    -0.3,
    0.2,
    0.11,
    0.36,
    0.18,
    crystalBase,
    crystalMid,
    crystalTip,
  );
  appendHexCrystalSpire(
    positions,
    colors,
    -0.18,
    0.1,
    -0.18,
    -0.26,
    -0.24,
    0.1,
    0.32,
    0.16,
    crystalBase,
    crystalMid,
    crystalTip,
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a composite cracked basalt geode cavity pivoted flush at y >= 0:
 * (1) Rough octagonal basalt outer bowl, (2) Recessed faceted sparkling crystal cavity.
 */
export function createGeodeBowlGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 8;

  const shellDark: readonly [number, number, number] = [0.18, 0.19, 0.22];
  const shellRim: readonly [number, number, number] = [0.34, 0.36, 0.42];
  const druseEdge: readonly [number, number, number] = [0.46, 0.35, 0.72];
  const druseCore: readonly [number, number, number] = [0.65, 0.92, 0.94];

  const outerR = 0.88;
  const rimR = 0.68;
  const innerR = 0.42;
  const rimY = 0.46;
  const floorY = 0.18;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const j0 = 0.92 + 0.12 * Math.sin(a0 * 3);
    const j1 = 0.92 + 0.12 * Math.sin(a1 * 3);

    const ox0 = Math.cos(a0) * outerR * j0;
    const oz0 = Math.sin(a0) * outerR * j0;
    const ox1 = Math.cos(a1) * outerR * j1;
    const oz1 = Math.sin(a1) * outerR * j1;

    const rx0 = Math.cos(a0) * rimR * j0;
    const rz0 = Math.sin(a0) * rimR * j0;
    const rx1 = Math.cos(a1) * rimR * j1;
    const rz1 = Math.sin(a1) * rimR * j1;

    const ix0 = Math.cos(a0) * innerR;
    const iz0 = Math.sin(a0) * innerR;
    const ix1 = Math.cos(a1) * innerR;
    const iz1 = Math.sin(a1) * innerR;

    const ry0 = rimY * (0.88 + 0.16 * Math.cos(a0 * 2 + 0.5));
    const ry1 = rimY * (0.88 + 0.16 * Math.cos(a1 * 2 + 0.5));

    // Outer rough basalt shell
    pushColoredTriangle(
      positions,
      colors,
      ox0,
      0,
      oz0,
      shellDark[0],
      shellDark[1],
      shellDark[2],
      rx0,
      ry0,
      rz0,
      shellRim[0],
      shellRim[1],
      shellRim[2],
      ox1,
      0,
      oz1,
      shellDark[0],
      shellDark[1],
      shellDark[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      ox1,
      0,
      oz1,
      shellDark[0],
      shellDark[1],
      shellDark[2],
      rx0,
      ry0,
      rz0,
      shellRim[0],
      shellRim[1],
      shellRim[2],
      rx1,
      ry1,
      rz1,
      shellRim[0],
      shellRim[1],
      shellRim[2],
    );

    // Inner crystalline cavity wall
    pushColoredTriangle(
      positions,
      colors,
      rx0,
      ry0,
      rz0,
      shellRim[0],
      shellRim[1],
      shellRim[2],
      ix0,
      floorY,
      iz0,
      druseEdge[0],
      druseEdge[1],
      druseEdge[2],
      rx1,
      ry1,
      rz1,
      shellRim[0],
      shellRim[1],
      shellRim[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      rx1,
      ry1,
      rz1,
      shellRim[0],
      shellRim[1],
      shellRim[2],
      ix0,
      floorY,
      iz0,
      druseEdge[0],
      druseEdge[1],
      druseEdge[2],
      ix1,
      floorY,
      iz1,
      druseEdge[0],
      druseEdge[1],
      druseEdge[2],
    );

    // Sparkling crystal floor cone
    pushColoredTriangle(
      positions,
      colors,
      ix0,
      floorY,
      iz0,
      druseEdge[0],
      druseEdge[1],
      druseEdge[2],
      0,
      floorY + 0.14,
      0,
      druseCore[0],
      druseCore[1],
      druseCore[2],
      ix1,
      floorY,
      iz1,
      druseEdge[0],
      druseEdge[1],
      druseEdge[2],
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
 * Builds a faceted 6-sided bipyramid crystalline resonance mote pivoted at y >= 0.
 */
export function createCrystalResonanceMoteGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 6;
  const r = 0.16;
  const midY = 0.19;
  const topY = 0.38;

  const botCol: readonly [number, number, number] = [0.72, 0.88, 1.0];
  const midCol: readonly [number, number, number] = [0.95, 0.96, 1.0];
  const topCol: readonly [number, number, number] = [1.0, 1.0, 1.0];

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;

    pushColoredTriangle(
      positions,
      colors,
      0,
      0,
      0,
      botCol[0],
      botCol[1],
      botCol[2],
      x1,
      midY,
      z1,
      midCol[0],
      midCol[1],
      midCol[2],
      x0,
      midY,
      z0,
      midCol[0],
      midCol[1],
      midCol[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      x0,
      midY,
      z0,
      midCol[0],
      midCol[1],
      midCol[2],
      x1,
      midY,
      z1,
      midCol[0],
      midCol[1],
      midCol[2],
      0,
      topY,
      0,
      topCol[0],
      topCol[1],
      topCol[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingCrystalGeode3D: React.FC<LivingCrystalGeode3DProps> = ({
  grid,
  crystalGeode,
  moisture,
  atmosphere,
  erosion,
  geothermal,
  stormAurora,
  volcanism,
  stepSimulation = false,
  enabled,
  prefersReducedMotion = false,
  scaleMultiplier = 1,
}) => {
  const groupRef = useRef<THREE.Group | null>(null);
  const clusterMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const geodeMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const moteMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const resonanceLightRef = useRef<THREE.PointLight | null>(null);
  const lastClusterCountRef = useRef(-1);
  const lastClusterSurgeRef = useRef(-1);
  const tintScratchRef = useRef(new THREE.Color());

  const clusterGeo = useMemo(() => createCrystalSpireClusterGeometry(), []);
  const geodeGeo = useMemo(() => createGeodeBowlGeometry(), []);
  const moteGeo = useMemo(() => createCrystalResonanceMoteGeometry(), []);

  // Distinct PBR roughness/metalness contrast: mineral crystalline spires vs matte basalt geode shells
  const clusterMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        emissive: '#3b2b68',
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.14,
        flatShading: true,
      }),
    [],
  );

  const geodeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        emissive: '#1c4f4c',
        emissiveIntensity: 0.08,
        roughness: 0.68,
        metalness: 0.08,
        flatShading: true,
      }),
    [],
  );

  const moteMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.54,
        blending: THREE.NormalBlending,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance tints once on mount
  useEffect(() => {
    const tint = tintScratchRef.current;

    const clusters = clusterMeshRef.current;
    if (clusters) {
      for (let i = 0; i < MAX_LIVING_CRYSTAL_CLUSTERS; i += 1) {
        const kind = crystalGeode.clusterKind[i] ?? CRYSTAL_KIND_AMETHYST;
        const palette =
          kind === CRYSTAL_KIND_TURQUOISE
            ? TURQUOISE_TINT_PALETTE
            : kind === CRYSTAL_KIND_AMETHYST
              ? AMETHYST_TINT_PALETTE
              : QUARTZ_TINT_PALETTE;
        tint.set(palette[i % palette.length]);
        clusters.setColorAt(i, tint);
      }
      if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;
      clusters.count = 0;
    }

    const geodes = geodeMeshRef.current;
    if (geodes) {
      for (let i = 0; i < MAX_LIVING_GEODE_BOWLS; i += 1) {
        tint.set(GEODE_TINT_PALETTE[i % GEODE_TINT_PALETTE.length]);
        geodes.setColorAt(i, tint);
      }
      if (geodes.instanceColor) geodes.instanceColor.needsUpdate = true;
      geodes.count = 0;
    }

    const motes = moteMeshRef.current;
    if (motes) {
      for (let i = 0; i < MAX_LIVING_CRYSTAL_MOTES; i += 1) {
        tint.set(MOTE_TINT_PALETTE[i % MOTE_TINT_PALETTE.length]);
        motes.setColorAt(i, tint);
      }
      if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
      motes.count = 0;
    }
  }, [crystalGeode]);

  useEffect(() => {
    const active = Boolean((enabled ?? true) && crystalGeode.enabled);
    if (groupRef.current) {
      groupRef.current.visible = active;
    }
    if (!active) {
      if (clusterMeshRef.current) {
        clusterMeshRef.current.count = 0;
        clusterMeshRef.current.visible = false;
      }
      if (geodeMeshRef.current) {
        geodeMeshRef.current.count = 0;
        geodeMeshRef.current.visible = false;
      }
      if (moteMeshRef.current) {
        moteMeshRef.current.count = 0;
        moteMeshRef.current.visible = false;
      }
      if (resonanceLightRef.current) {
        resonanceLightRef.current.intensity = 0;
      }
    }
  }, [enabled, crystalGeode]);

  // Explicit Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingCrystalGeodeResources(
        clusterGeo,
        geodeGeo,
        moteGeo,
        clusterMat,
        geodeMat,
        moteMat,
      );
    },
    [clusterGeo, geodeGeo, moteGeo, clusterMat, geodeMat, moteMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    moisture: moisture ?? null,
    atmosphere: atmosphere ?? null,
    erosion: erosion ?? null,
    geothermal: geothermal ?? null,
    stormAurora: stormAurora ?? null,
    volcanism: volcanism ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.erosion = erosion ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.stormAurora = stormAurora ?? null;
  stepOptionsRef.current.volcanism = volcanism ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const writeOptionsRef = useRef({
    prefersReducedMotion,
    scaleMultiplier,
  });
  writeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  writeOptionsRef.current.scaleMultiplier = scaleMultiplier;

  useFrame((_, delta) => {
    const active = Boolean((enabled ?? true) && crystalGeode.enabled);
    const group = groupRef.current;
    const clusters = clusterMeshRef.current;
    const geodes = geodeMeshRef.current;
    const motes = moteMeshRef.current;
    const resonanceLight = resonanceLightRef.current;

    if (group) {
      group.visible = active;
    }

    if (!active) {
      if (clusters) {
        if (clusters.count !== 0) clusters.count = 0;
        clusters.visible = false;
      }
      if (geodes) {
        if (geodes.count !== 0) geodes.count = 0;
        geodes.visible = false;
      }
      if (motes) {
        if (motes.count !== 0) motes.count = 0;
        motes.visible = false;
      }
      if (resonanceLight && resonanceLight.intensity !== 0) {
        resonanceLight.intensity = 0;
      }
      return;
    }

    if (stepSimulation) {
      stepLivingCrystalGeodes(grid, crystalGeode, delta, stepOptionsRef.current);
    }

    const writeOptions = writeOptionsRef.current;

    if (clusters) {
      const count = writeLivingCrystalClusterMatrices(
        grid,
        crystalGeode,
        clusters.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      clusters.count = count;
      clusters.visible = count > 0;
      clusters.instanceMatrix.needsUpdate = true;

      if (
        count > 0 &&
        (count !== lastClusterCountRef.current ||
          crystalGeode.totalResonanceSurges !== lastClusterSurgeRef.current)
      ) {
        lastClusterCountRef.current = count;
        lastClusterSurgeRef.current = crystalGeode.totalResonanceSurges;
        const tint = tintScratchRef.current;
        for (let i = 0; i < count; i += 1) {
          const kind = crystalGeode.clusterKind[i];
          const palette =
            kind === CRYSTAL_KIND_TURQUOISE
              ? TURQUOISE_TINT_PALETTE
              : kind === CRYSTAL_KIND_AMETHYST
                ? AMETHYST_TINT_PALETTE
                : QUARTZ_TINT_PALETTE;
          tint.set(palette[i % palette.length]);
          clusters.setColorAt(i, tint);
        }
        if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;
      }
    }

    if (geodes) {
      const geodeCount = writeLivingGeodeBowlMatrices(
        grid,
        crystalGeode,
        geodes.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      geodes.count = geodeCount;
      geodes.visible = geodeCount > 0;
      geodes.instanceMatrix.needsUpdate = true;
    }

    if (motes) {
      const moteCount = writeLivingCrystalMoteMatrices(
        crystalGeode,
        motes.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      motes.count = moteCount;
      motes.visible = moteCount > 0;
      motes.instanceMatrix.needsUpdate = true;
    }

    if (resonanceLight) {
      if (crystalGeode.resonanceGlowIntensity01 <= 0.05) {
        resonanceLight.intensity = 0;
      } else {
        resonanceLight.position.set(
          crystalGeode.resonanceGlowWorldX,
          crystalGeode.resonanceGlowWorldY,
          crystalGeode.resonanceGlowWorldZ,
        );
        const pulse = prefersReducedMotion
          ? 1
          : 0.9 + Math.sin(crystalGeode.elapsedSimTime * 3.1) * 0.12;
        resonanceLight.intensity = crystalGeode.resonanceGlowIntensity01 * 2.8 * pulse;
      }
    }
  });

  const initialVisible = Boolean((enabled ?? true) && crystalGeode.enabled);

  return (
    <group ref={groupRef} name="living_crystal_geode_3d" visible={initialVisible}>
      <pointLight
        ref={resonanceLightRef}
        color="#9b87c9"
        intensity={0}
        distance={11}
        decay={2}
      />
      <instancedMesh
        ref={geodeMeshRef}
        args={[geodeGeo, geodeMat, MAX_LIVING_GEODE_BOWLS]}
        visible={initialVisible}
        castShadow
        receiveShadow
        frustumCulled={false}
        renderOrder={3}
      />
      <instancedMesh
        ref={clusterMeshRef}
        args={[clusterGeo, clusterMat, MAX_LIVING_CRYSTAL_CLUSTERS]}
        visible={initialVisible}
        castShadow
        receiveShadow
        frustumCulled={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={moteMeshRef}
        args={[moteGeo, moteMat, MAX_LIVING_CRYSTAL_MOTES]}
        visible={initialVisible}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  );
};

export default LivingCrystalGeode3D;
