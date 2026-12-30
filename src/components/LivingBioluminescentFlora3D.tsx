import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingForestGroveState } from '../utils/livingForestGroveEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingWeatherCloudsState } from '../utils/livingWeatherCloudsEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingTectonicVolcanismState } from '../utils/livingTectonicVolcanismEngine';
import type { LivingCrystalGeodeState } from '../utils/livingCrystalGeodeEngine';
import {
  disposeLivingBioluminescentFloraResources,
  type LivingBioluminescentFloraState,
  MAX_LIVING_MYCELIUM_CLUSTERS,
  MAX_LIVING_SPORE_LANTERNS,
  MAX_LIVING_SPORE_MOTES,
  MYCELIUM_KIND_CYAN,
  MYCELIUM_KIND_INDIGO,
  stepLivingBioluminescentFlora,
  writeLivingMyceliumClusterMatrices,
  writeLivingSporeLanternMatrices,
  writeLivingSporeMoteMatrices,
} from '../utils/livingBioluminescentFloraEngine';

export interface LivingBioluminescentFlora3DProps {
  grid: LivingTerrainGrid;
  bioluminescentFlora: LivingBioluminescentFloraState;
  moisture?: LivingSoilMoistureState;
  forest?: LivingForestGroveState;
  atmosphere?: LivingAtmosphereState;
  weather?: LivingWeatherCloudsState;
  geothermal?: LivingGeothermalVentsState;
  volcanism?: LivingTectonicVolcanismState;
  crystalGeode?: LivingCrystalGeodeState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const CYAN_TINT_PALETTE = ['#2dd4bf', '#5eead4', '#38bdf8', '#67e8f9'] as const;
const INDIGO_TINT_PALETTE = ['#818cf8', '#a78bfa', '#60a5fa', '#c084fc'] as const;
const EMERALD_TINT_PALETTE = ['#34d399', '#6ee7b7', '#2dd4bf', '#a7f3d0'] as const;

const LANTERN_TINT_PALETTE = ['#5eead4', '#99f6e4', '#a5b4fc', '#6ee7b7'] as const;
const MOTE_TINT_PALETTE = ['#99f6e4', '#c4b5fd', '#6ee7b7', '#bae6fd'] as const;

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

function appendLuminousMushroom(
  positions: number[],
  colors: number[],
  baseX: number,
  baseY: number,
  baseZ: number,
  tiltX: number,
  tiltZ: number,
  stalkRadius: number,
  stalkHeight: number,
  capRadius: number,
  capHeight: number,
  stalkRgb: readonly [number, number, number],
  gillRgb: readonly [number, number, number],
  capEdgeRgb: readonly [number, number, number],
  capCrownRgb: readonly [number, number, number],
): void {
  const sides = 7;
  const topX = baseX + Math.sin(tiltZ) * stalkHeight;
  const topY = baseY + stalkHeight;
  const topZ = baseZ + Math.sin(tiltX) * stalkHeight;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const sb0x = baseX + Math.cos(a0) * stalkRadius;
    const sb0z = baseZ + Math.sin(a0) * stalkRadius;
    const sb1x = baseX + Math.cos(a1) * stalkRadius;
    const sb1z = baseZ + Math.sin(a1) * stalkRadius;

    const st0x = topX + Math.cos(a0) * stalkRadius * 0.72;
    const st0z = topZ + Math.sin(a0) * stalkRadius * 0.72;
    const st1x = topX + Math.cos(a1) * stalkRadius * 0.72;
    const st1z = topZ + Math.sin(a1) * stalkRadius * 0.72;

    // Stalk cylinder facet
    pushColoredTriangle(
      positions,
      colors,
      sb0x,
      baseY,
      sb0z,
      stalkRgb[0],
      stalkRgb[1],
      stalkRgb[2],
      st0x,
      topY,
      st0z,
      stalkRgb[0],
      stalkRgb[1],
      stalkRgb[2],
      sb1x,
      baseY,
      sb1z,
      stalkRgb[0],
      stalkRgb[1],
      stalkRgb[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      sb1x,
      baseY,
      sb1z,
      stalkRgb[0],
      stalkRgb[1],
      stalkRgb[2],
      st0x,
      topY,
      st0z,
      stalkRgb[0],
      stalkRgb[1],
      stalkRgb[2],
      st1x,
      topY,
      st1z,
      stalkRgb[0],
      stalkRgb[1],
      stalkRgb[2],
    );

    const rim0x = topX + Math.cos(a0) * capRadius;
    const rim0z = topZ + Math.sin(a0) * capRadius;
    const rim1x = topX + Math.cos(a1) * capRadius;
    const rim1z = topZ + Math.sin(a1) * capRadius;
    const rimY = topY - capHeight * 0.08;
    const crownY = topY + capHeight;

    // Glowing gill underside
    pushColoredTriangle(
      positions,
      colors,
      topX,
      topY - 0.02,
      topZ,
      gillRgb[0],
      gillRgb[1],
      gillRgb[2],
      rim0x,
      rimY,
      rim0z,
      gillRgb[0],
      gillRgb[1],
      gillRgb[2],
      rim1x,
      rimY,
      rim1z,
      gillRgb[0],
      gillRgb[1],
      gillRgb[2],
    );

    // Upper mushroom cap dome
    pushColoredTriangle(
      positions,
      colors,
      rim0x,
      rimY,
      rim0z,
      capEdgeRgb[0],
      capEdgeRgb[1],
      capEdgeRgb[2],
      topX,
      crownY,
      topZ,
      capCrownRgb[0],
      capCrownRgb[1],
      capCrownRgb[2],
      rim1x,
      rimY,
      rim1z,
      capEdgeRgb[0],
      capEdgeRgb[1],
      capEdgeRgb[2],
    );
  }
}

/**
 * Builds a composite 3-part low-poly bioluminescent mushroom cluster pivoted flush at y >= 0:
 * (1) Mossy humus root pad, (2) Curved pale stalks, (3) Multi-height glowing caps & gills.
 */
export function createBioluminescentCapClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const mossDark: readonly [number, number, number] = [0.14, 0.25, 0.24];
  const mossTop: readonly [number, number, number] = [0.22, 0.42, 0.38];
  const stalkRgb: readonly [number, number, number] = [0.68, 0.78, 0.8];
  const gillRgb: readonly [number, number, number] = [0.95, 1.0, 0.96];
  const capEdgeRgb: readonly [number, number, number] = [0.52, 0.88, 0.92];
  const capCrownRgb: readonly [number, number, number] = [0.94, 0.98, 1.0];

  // Part 1: Faceted mossy humus base pad
  const padSides = 7;
  const padR = 0.56;
  const padTopR = 0.38;
  const padH = 0.14;
  for (let i = 0; i < padSides; i += 1) {
    const a0 = (i / padSides) * Math.PI * 2;
    const a1 = ((i + 1) / padSides) * Math.PI * 2;
    const j0 = 0.92 + 0.12 * Math.sin(a0 * 3);
    const j1 = 0.92 + 0.12 * Math.sin(a1 * 3);

    const ox0 = Math.cos(a0) * padR * j0;
    const oz0 = Math.sin(a0) * padR * j0;
    const ox1 = Math.cos(a1) * padR * j1;
    const oz1 = Math.sin(a1) * padR * j1;
    const tx0 = Math.cos(a0) * padTopR * j0;
    const tz0 = Math.sin(a0) * padTopR * j0;
    const tx1 = Math.cos(a1) * padTopR * j1;
    const tz1 = Math.sin(a1) * padTopR * j1;

    pushColoredTriangle(
      positions,
      colors,
      ox0,
      0,
      oz0,
      mossDark[0],
      mossDark[1],
      mossDark[2],
      tx0,
      padH,
      tz0,
      mossTop[0],
      mossTop[1],
      mossTop[2],
      ox1,
      0,
      oz1,
      mossDark[0],
      mossDark[1],
      mossDark[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      ox1,
      0,
      oz1,
      mossDark[0],
      mossDark[1],
      mossDark[2],
      tx0,
      padH,
      tz0,
      mossTop[0],
      mossTop[1],
      mossTop[2],
      tx1,
      padH,
      tz1,
      mossTop[0],
      mossTop[1],
      mossTop[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      tx0,
      padH,
      tz0,
      mossTop[0],
      mossTop[1],
      mossTop[2],
      0,
      padH + 0.03,
      0,
      mossTop[0],
      mossTop[1],
      mossTop[2],
      tx1,
      padH,
      tz1,
      mossTop[0],
      mossTop[1],
      mossTop[2],
    );
  }

  // Part 2 & 3: Tall central cap + 2 leaning companion mushrooms
  appendLuminousMushroom(
    positions,
    colors,
    0,
    0.1,
    0,
    0.06,
    -0.05,
    0.09,
    0.58,
    0.34,
    0.22,
    stalkRgb,
    gillRgb,
    capEdgeRgb,
    capCrownRgb,
  );
  appendLuminousMushroom(
    positions,
    colors,
    0.22,
    0.08,
    0.14,
    0.2,
    0.24,
    0.065,
    0.38,
    0.22,
    0.15,
    stalkRgb,
    gillRgb,
    capEdgeRgb,
    capCrownRgb,
  );
  appendLuminousMushroom(
    positions,
    colors,
    -0.2,
    0.08,
    -0.14,
    -0.22,
    -0.2,
    0.058,
    0.32,
    0.19,
    0.13,
    stalkRgb,
    gillRgb,
    capEdgeRgb,
    capCrownRgb,
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a composite coral-fungus mycelial spore lantern pod pivoted flush at y >= 0:
 * (1) Fluted bark/moss outer chalice, (2) Recessed bioluminescent spore core.
 */
export function createLuminousSporePodGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 8;

  const barkDark: readonly [number, number, number] = [0.16, 0.22, 0.23];
  const rimRgb: readonly [number, number, number] = [0.28, 0.48, 0.46];
  const coreEdge: readonly [number, number, number] = [0.35, 0.85, 0.78];
  const coreGlow: readonly [number, number, number] = [0.9, 1.0, 0.96];

  const outerR = 0.76;
  const rimR = 0.6;
  const innerR = 0.34;
  const rimY = 0.38;
  const floorY = 0.16;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const j0 = 0.92 + 0.12 * Math.sin(a0 * 4);
    const j1 = 0.92 + 0.12 * Math.sin(a1 * 4);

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

    const ry0 = rimY * (0.86 + 0.18 * Math.cos(a0 * 3));
    const ry1 = rimY * (0.86 + 0.18 * Math.cos(a1 * 3));

    // Outer fluted bark shell
    pushColoredTriangle(
      positions,
      colors,
      ox0,
      0,
      oz0,
      barkDark[0],
      barkDark[1],
      barkDark[2],
      rx0,
      ry0,
      rz0,
      rimRgb[0],
      rimRgb[1],
      rimRgb[2],
      ox1,
      0,
      oz1,
      barkDark[0],
      barkDark[1],
      barkDark[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      ox1,
      0,
      oz1,
      barkDark[0],
      barkDark[1],
      barkDark[2],
      rx0,
      ry0,
      rz0,
      rimRgb[0],
      rimRgb[1],
      rimRgb[2],
      rx1,
      ry1,
      rz1,
      rimRgb[0],
      rimRgb[1],
      rimRgb[2],
    );

    // Inner luminous chalice wall
    pushColoredTriangle(
      positions,
      colors,
      rx0,
      ry0,
      rz0,
      rimRgb[0],
      rimRgb[1],
      rimRgb[2],
      ix0,
      floorY,
      iz0,
      coreEdge[0],
      coreEdge[1],
      coreEdge[2],
      rx1,
      ry1,
      rz1,
      rimRgb[0],
      rimRgb[1],
      rimRgb[2],
    );
    pushColoredTriangle(
      positions,
      colors,
      rx1,
      ry1,
      rz1,
      rimRgb[0],
      rimRgb[1],
      rimRgb[2],
      ix0,
      floorY,
      iz0,
      coreEdge[0],
      coreEdge[1],
      coreEdge[2],
      ix1,
      floorY,
      iz1,
      coreEdge[0],
      coreEdge[1],
      coreEdge[2],
    );

    // Central spore lantern dome
    pushColoredTriangle(
      positions,
      colors,
      ix0,
      floorY,
      iz0,
      coreEdge[0],
      coreEdge[1],
      coreEdge[2],
      0,
      floorY + 0.24,
      0,
      coreGlow[0],
      coreGlow[1],
      coreGlow[2],
      ix1,
      floorY,
      iz1,
      coreEdge[0],
      coreEdge[1],
      coreEdge[2],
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
 * Builds a faceted octahedral drifting nocturnal spore mote pivoted at y >= 0.
 */
export function createBioluminescentSporeMoteGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 5;
  const r = 0.14;
  const midY = 0.14;
  const topY = 0.28;

  const botCol: readonly [number, number, number] = [0.6, 0.96, 0.88];
  const midCol: readonly [number, number, number] = [0.9, 1.0, 0.96];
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

export const LivingBioluminescentFlora3D: React.FC<LivingBioluminescentFlora3DProps> = ({
  grid,
  bioluminescentFlora,
  moisture,
  forest,
  atmosphere,
  weather,
  geothermal,
  volcanism,
  crystalGeode,
  stepSimulation = false,
  prefersReducedMotion = false,
}) => {
  const clusterMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const lanternMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const moteMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const glowLightRef = useRef<THREE.PointLight | null>(null);
  const lastClusterCountRef = useRef(-1);
  const lastBloomCountRef = useRef(-1);
  const tintScratchRef = useRef(new THREE.Color());

  const clusterGeo = useMemo(() => createBioluminescentCapClusterGeometry(), []);
  const lanternGeo = useMemo(() => createLuminousSporePodGeometry(), []);
  const moteGeo = useMemo(() => createBioluminescentSporeMoteGeometry(), []);

  // Distinct PBR roughness/metalness contrast: velvety luminous mushroom caps vs matte bark spore lanterns
  const clusterMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        emissive: '#0d7a70',
        emissiveIntensity: 0.22,
        roughness: 0.38,
        metalness: 0.06,
        flatShading: true,
      }),
    [],
  );

  const lanternMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        emissive: '#0f665f',
        emissiveIntensity: 0.16,
        roughness: 0.64,
        metalness: 0.04,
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

    const clusters = clusterMeshRef.current;
    if (clusters) {
      for (let i = 0; i < MAX_LIVING_MYCELIUM_CLUSTERS; i += 1) {
        const kind = bioluminescentFlora.clusterKind[i] ?? MYCELIUM_KIND_CYAN;
        const palette =
          kind === MYCELIUM_KIND_INDIGO
            ? INDIGO_TINT_PALETTE
            : kind === MYCELIUM_KIND_CYAN
              ? CYAN_TINT_PALETTE
              : EMERALD_TINT_PALETTE;
        tint.set(palette[i % palette.length]);
        clusters.setColorAt(i, tint);
      }
      if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;
      clusters.count = 0;
    }

    const lanterns = lanternMeshRef.current;
    if (lanterns) {
      for (let i = 0; i < MAX_LIVING_SPORE_LANTERNS; i += 1) {
        tint.set(LANTERN_TINT_PALETTE[i % LANTERN_TINT_PALETTE.length]);
        lanterns.setColorAt(i, tint);
      }
      if (lanterns.instanceColor) lanterns.instanceColor.needsUpdate = true;
      lanterns.count = 0;
    }

    const motes = moteMeshRef.current;
    if (motes) {
      for (let i = 0; i < MAX_LIVING_SPORE_MOTES; i += 1) {
        tint.set(MOTE_TINT_PALETTE[i % MOTE_TINT_PALETTE.length]);
        motes.setColorAt(i, tint);
      }
      if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
      motes.count = 0;
    }
  }, [bioluminescentFlora]);

  // Explicit Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingBioluminescentFloraResources(
        clusterGeo,
        lanternGeo,
        moteGeo,
        clusterMat,
        lanternMat,
        moteMat,
      );
    },
    [clusterGeo, lanternGeo, moteGeo, clusterMat, lanternMat, moteMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    moisture: moisture ?? null,
    forest: forest ?? null,
    atmosphere: atmosphere ?? null,
    weather: weather ?? null,
    geothermal: geothermal ?? null,
    volcanism: volcanism ?? null,
    crystalGeode: crystalGeode ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.forest = forest ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.weather = weather ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.volcanism = volcanism ?? null;
  stepOptionsRef.current.crystalGeode = crystalGeode ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingBioluminescentFlora(grid, bioluminescentFlora, delta, stepOptionsRef.current);
    }

    const clusters = clusterMeshRef.current;
    const lanterns = lanternMeshRef.current;
    const motes = moteMeshRef.current;
    const glowLight = glowLightRef.current;

    if (!bioluminescentFlora.enabled) {
      if (clusters && clusters.count !== 0) clusters.count = 0;
      if (lanterns && lanterns.count !== 0) lanterns.count = 0;
      if (motes && motes.count !== 0) motes.count = 0;
      if (glowLight && glowLight.intensity !== 0) glowLight.intensity = 0;
      return;
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    if (clusters) {
      const count = writeLivingMyceliumClusterMatrices(
        grid,
        bioluminescentFlora,
        clusters.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      clusters.count = count;
      clusters.instanceMatrix.needsUpdate = true;

      if (
        count > 0 &&
        (count !== lastClusterCountRef.current ||
          bioluminescentFlora.totalSporeBlooms !== lastBloomCountRef.current)
      ) {
        lastClusterCountRef.current = count;
        lastBloomCountRef.current = bioluminescentFlora.totalSporeBlooms;
        const tint = tintScratchRef.current;
        for (let i = 0; i < count; i += 1) {
          const kind = bioluminescentFlora.clusterKind[i];
          const palette =
            kind === MYCELIUM_KIND_INDIGO
              ? INDIGO_TINT_PALETTE
              : kind === MYCELIUM_KIND_CYAN
                ? CYAN_TINT_PALETTE
                : EMERALD_TINT_PALETTE;
          tint.set(palette[i % palette.length]);
          clusters.setColorAt(i, tint);
        }
        if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;
      }
    }

    if (lanterns) {
      lanterns.count = writeLivingSporeLanternMatrices(
        grid,
        bioluminescentFlora,
        lanterns.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      lanterns.instanceMatrix.needsUpdate = true;
    }

    if (motes) {
      motes.count = writeLivingSporeMoteMatrices(
        bioluminescentFlora,
        motes.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      motes.instanceMatrix.needsUpdate = true;
    }

    if (glowLight) {
      if (bioluminescentFlora.glowIntensity01 <= 0.05) {
        glowLight.intensity = 0;
      } else {
        glowLight.position.set(
          bioluminescentFlora.glowWorldX,
          bioluminescentFlora.glowWorldY,
          bioluminescentFlora.glowWorldZ,
        );
        const pulse = prefersReducedMotion
          ? 1
          : 0.9 + Math.sin(bioluminescentFlora.elapsedSimTime * 2.6) * 0.12;
        glowLight.intensity = bioluminescentFlora.glowIntensity01 * 3.2 * pulse;
      }
    }
  });

  return (
    <group name="living_bioluminescent_flora_3d">
      <pointLight
        ref={glowLightRef}
        color="#4ea8a0"
        intensity={0}
        distance={12}
        decay={2}
      />
      <instancedMesh
        ref={lanternMeshRef}
        args={[lanternGeo, lanternMat, MAX_LIVING_SPORE_LANTERNS]}
        castShadow
        receiveShadow
        frustumCulled={false}
        renderOrder={3}
      />
      <instancedMesh
        ref={clusterMeshRef}
        args={[clusterGeo, clusterMat, MAX_LIVING_MYCELIUM_CLUSTERS]}
        castShadow
        receiveShadow
        frustumCulled={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={moteMeshRef}
        args={[moteGeo, moteMat, MAX_LIVING_SPORE_MOTES]}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  );
};

export default LivingBioluminescentFlora3D;
