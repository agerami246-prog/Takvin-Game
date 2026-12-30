import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingForestGroveState } from '../utils/livingForestGroveEngine';
import {
  disposeLivingBiomeFaunaResources,
  FaunaWingSide,
  LivingBiomeFaunaState,
  MAX_LIVING_BUTTERFLIES,
  MAX_LIVING_DRAGONFLIES,
  MAX_LIVING_SONGBIRDS,
  stepLivingBiomeFauna,
  writeButterflyBodyMatrices,
  writeButterflyWingMatrices,
  writeDragonflyBodyMatrices,
  writeDragonflyWingMatrices,
  writeSongbirdBodyMatrices,
  writeSongbirdWingMatrices,
} from '../utils/livingBiomeFaunaEngine';

export interface LivingBiomeFauna3DProps {
  grid: LivingTerrainGrid;
  fauna: LivingBiomeFaunaState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  forest?: LivingForestGroveState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const BUTTERFLY_TINT_PALETTE = [
  '#ffd166',
  '#ff9f68',
  '#ffe58f',
  '#8be9fd',
  '#f7b2d9',
] as const;

const DRAGONFLY_TINT_PALETTE = [
  '#56e0d8',
  '#4cc9f0',
  '#6ee7b7',
  '#7dd3fc',
] as const;

const SONGBIRD_BODY_PALETTE = [
  '#f4a261',
  '#e9c46a',
  '#7ec8e3',
  '#e76f51',
  '#d8e2dc',
] as const;

const SONGBIRD_WING_PALETTE = [
  '#d9823b',
  '#c79c3f',
  '#4ea8cc',
  '#c8553d',
  '#9fb3b5',
] as const;

const REDUCED_MOTION_STEP_OPTIONS = { prefersReducedMotion: true } as const;
const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

function appendColoredTri(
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
 * Appends an elongated low-poly diamond/octahedron segment along the Z axis (forward = +Z).
 */
function appendSpindleSegment(
  positions: number[],
  colors: number[],
  zBack: number,
  zMid: number,
  zFront: number,
  rx: number,
  ry: number,
  yOffset: number,
  backColor: readonly [number, number, number],
  midColor: readonly [number, number, number],
  frontColor: readonly [number, number, number],
): void {
  const topY = yOffset + ry;
  const botY = yOffset - ry;

  // Front pyramid (zMid -> zFront)
  appendColoredTri(
    positions, colors,
    0, topY, zMid, midColor[0], midColor[1], midColor[2],
    rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zFront, frontColor[0], frontColor[1], frontColor[2],
  );
  appendColoredTri(
    positions, colors,
    rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, botY, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zFront, frontColor[0], frontColor[1], frontColor[2],
  );
  appendColoredTri(
    positions, colors,
    0, botY, zMid, midColor[0], midColor[1], midColor[2],
    -rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zFront, frontColor[0], frontColor[1], frontColor[2],
  );
  appendColoredTri(
    positions, colors,
    -rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, topY, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zFront, frontColor[0], frontColor[1], frontColor[2],
  );

  // Back pyramid (zMid -> zBack)
  appendColoredTri(
    positions, colors,
    rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, topY, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zBack, backColor[0], backColor[1], backColor[2],
  );
  appendColoredTri(
    positions, colors,
    0, botY, zMid, midColor[0], midColor[1], midColor[2],
    rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zBack, backColor[0], backColor[1], backColor[2],
  );
  appendColoredTri(
    positions, colors,
    -rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, botY, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zBack, backColor[0], backColor[1], backColor[2],
  );
  appendColoredTri(
    positions, colors,
    0, topY, zMid, midColor[0], midColor[1], midColor[2],
    -rx, yOffset, zMid, midColor[0], midColor[1], midColor[2],
    0, yOffset, zBack, backColor[0], backColor[1], backColor[2],
  );
}

/**
 * Builds a multi-segment low-poly butterfly body (head + thorax + tapered abdomen) facing +Z.
 */
export function createButterflyBodyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const darkCore: readonly [number, number, number] = [0.22, 0.19, 0.24];
  const warmThorax: readonly [number, number, number] = [0.36, 0.28, 0.26];
  const brightHead: readonly [number, number, number] = [0.48, 0.38, 0.3];

  appendSpindleSegment(positions, colors, -0.52, -0.1, 0.28, 0.1, 0.1, 0, darkCore, warmThorax, warmThorax);
  appendSpindleSegment(positions, colors, 0.16, 0.34, 0.5, 0.11, 0.11, 0.03, warmThorax, brightHead, brightHead);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a scalloped dual-lobe low-poly butterfly wing (forewing + hindwing) hinged at x = 0.
 * side = +1 builds the right wing (+X), side = -1 builds the mirrored left wing (-X).
 */
export function createButterflyWingGeometry(side: FaunaWingSide): THREE.BufferGeometry {
  const s = side >= 0 ? 1 : -1;
  const positions: number[] = [];
  const colors: number[] = [];

  const rootCol: readonly [number, number, number] = [0.82, 0.72, 0.58];
  const midCol: readonly [number, number, number] = [1.0, 0.96, 0.88];
  const edgeCol: readonly [number, number, number] = [0.95, 0.78, 0.62];

  // Upper forewing (2 faceted triangles for organic camber)
  appendColoredTri(
    positions, colors,
    0, 0.02, 0.24, rootCol[0], rootCol[1], rootCol[2],
    s * 0.96, 0.08, 0.58, edgeCol[0], edgeCol[1], edgeCol[2],
    s * 1.18, 0.03, 0.04, midCol[0], midCol[1], midCol[2],
  );
  appendColoredTri(
    positions, colors,
    0, 0.02, 0.24, rootCol[0], rootCol[1], rootCol[2],
    s * 1.18, 0.03, 0.04, midCol[0], midCol[1], midCol[2],
    0, 0.0, -0.1, rootCol[0], rootCol[1], rootCol[2],
  );

  // Lower hindwing lobe
  appendColoredTri(
    positions, colors,
    0, 0.0, -0.04, rootCol[0], rootCol[1], rootCol[2],
    s * 0.84, 0.01, -0.14, midCol[0], midCol[1], midCol[2],
    s * 0.58, -0.02, -0.68, edgeCol[0], edgeCol[1], edgeCol[2],
  );
  appendColoredTri(
    positions, colors,
    0, 0.0, -0.04, rootCol[0], rootCol[1], rootCol[2],
    s * 0.58, -0.02, -0.68, edgeCol[0], edgeCol[1], edgeCol[2],
    0, -0.01, -0.44, rootCol[0], rootCol[1], rootCol[2],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds an elongated iridescent dragonfly body (faceted head + thorax + slim tail) facing +Z.
 */
export function createDragonflyBodyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const tailTip: readonly [number, number, number] = [0.22, 0.62, 0.72];
  const thoraxCol: readonly [number, number, number] = [0.38, 0.92, 0.86];
  const headCol: readonly [number, number, number] = [0.68, 0.98, 1.0];

  // Elongated segmented tail
  appendSpindleSegment(positions, colors, -1.15, -0.48, -0.04, 0.055, 0.055, 0, tailTip, thoraxCol, thoraxCol);
  // Sculpted thorax
  appendSpindleSegment(positions, colors, -0.1, 0.14, 0.36, 0.11, 0.11, 0.02, thoraxCol, thoraxCol, headCol);
  // Compact compound-eye head
  appendSpindleSegment(positions, colors, 0.3, 0.44, 0.56, 0.12, 0.1, 0.03, thoraxCol, headCol, headCol);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a sleek double-blade dragonfly wing pair (fore + hind blade) hinged at x = 0.
 */
export function createDragonflyWingGeometry(side: FaunaWingSide): THREE.BufferGeometry {
  const s = side >= 0 ? 1 : -1;
  const positions: number[] = [];
  const colors: number[] = [];

  const baseCol: readonly [number, number, number] = [0.76, 0.96, 1.0];
  const tipCol: readonly [number, number, number] = [0.96, 1.0, 1.0];

  // Slender swept forewing blade
  appendColoredTri(
    positions, colors,
    0, 0.04, 0.2, baseCol[0], baseCol[1], baseCol[2],
    s * 1.12, 0.06, 0.32, tipCol[0], tipCol[1], tipCol[2],
    s * 1.04, 0.04, 0.1, tipCol[0], tipCol[1], tipCol[2],
  );
  // Secondary slightly rear-swept hindwing blade
  appendColoredTri(
    positions, colors,
    0, 0.03, 0.06, baseCol[0], baseCol[1], baseCol[2],
    s * 0.96, 0.04, 0.02, tipCol[0], tipCol[1], tipCol[2],
    s * 0.86, 0.02, -0.18, tipCol[0], tipCol[1], tipCol[2],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a composite low-poly songbird body (beak + head + sculpted chest + fanned tail) facing +Z.
 */
export function createSongbirdBodyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const tailCol: readonly [number, number, number] = [0.46, 0.42, 0.48];
  const chestCol: readonly [number, number, number] = [0.96, 0.92, 0.86];
  const headCol: readonly [number, number, number] = [0.88, 0.82, 0.78];
  const beakCol: readonly [number, number, number] = [0.98, 0.78, 0.32];

  // Streamlined chest / fuselage
  appendSpindleSegment(positions, colors, -0.52, 0.0, 0.42, 0.22, 0.2, 0, tailCol, chestCol, headCol);
  // Head crown
  appendSpindleSegment(positions, colors, 0.24, 0.44, 0.62, 0.15, 0.15, 0.08, chestCol, headCol, headCol);
  // Pointed beak
  appendSpindleSegment(positions, colors, 0.56, 0.62, 0.84, 0.06, 0.05, 0.08, beakCol, beakCol, beakCol);

  // Fanned forked tail feathers (2 faceted horizontal blades)
  appendColoredTri(
    positions, colors,
    0, 0.02, -0.44, tailCol[0], tailCol[1], tailCol[2],
    0.26, 0.04, -0.92, tailCol[0], tailCol[1], tailCol[2],
    0, 0.01, -0.78, chestCol[0], chestCol[1], chestCol[2],
  );
  appendColoredTri(
    positions, colors,
    0, 0.02, -0.44, tailCol[0], tailCol[1], tailCol[2],
    0, 0.01, -0.78, chestCol[0], chestCol[1], chestCol[2],
    -0.26, 0.04, -0.92, tailCol[0], tailCol[1], tailCol[2],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a swept, cambered low-poly songbird wing hinged at x = 0.
 */
export function createSongbirdWingGeometry(side: FaunaWingSide): THREE.BufferGeometry {
  const s = side >= 0 ? 1 : -1;
  const positions: number[] = [];
  const colors: number[] = [];

  const shoulderCol: readonly [number, number, number] = [0.92, 0.9, 0.86];
  const midFeather: readonly [number, number, number] = [0.76, 0.74, 0.72];
  const tipFeather: readonly [number, number, number] = [0.42, 0.4, 0.44];

  // Inner wing camber (root -> wrist)
  appendColoredTri(
    positions, colors,
    0, 0.06, 0.24, shoulderCol[0], shoulderCol[1], shoulderCol[2],
    s * 0.72, 0.12, 0.14, midFeather[0], midFeather[1], midFeather[2],
    s * 0.64, 0.04, -0.26, midFeather[0], midFeather[1], midFeather[2],
  );
  appendColoredTri(
    positions, colors,
    0, 0.06, 0.24, shoulderCol[0], shoulderCol[1], shoulderCol[2],
    s * 0.64, 0.04, -0.26, midFeather[0], midFeather[1], midFeather[2],
    0, 0.02, -0.22, shoulderCol[0], shoulderCol[1], shoulderCol[2],
  );

  // Outer swept primary wingtip
  appendColoredTri(
    positions, colors,
    s * 0.72, 0.12, 0.14, midFeather[0], midFeather[1], midFeather[2],
    s * 1.48, 0.05, -0.18, tipFeather[0], tipFeather[1], tipFeather[2],
    s * 0.64, 0.04, -0.26, midFeather[0], midFeather[1], midFeather[2],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export const LivingBiomeFauna3D: React.FC<LivingBiomeFauna3DProps> = ({
  grid,
  fauna,
  flow,
  moisture,
  forest,
  stepSimulation = false,
  prefersReducedMotion = false,
}) => {
  const butterflyBodyRef = useRef<THREE.InstancedMesh | null>(null);
  const butterflyLeftWingRef = useRef<THREE.InstancedMesh | null>(null);
  const butterflyRightWingRef = useRef<THREE.InstancedMesh | null>(null);

  const dragonflyBodyRef = useRef<THREE.InstancedMesh | null>(null);
  const dragonflyLeftWingRef = useRef<THREE.InstancedMesh | null>(null);
  const dragonflyRightWingRef = useRef<THREE.InstancedMesh | null>(null);

  const songbirdBodyRef = useRef<THREE.InstancedMesh | null>(null);
  const songbirdLeftWingRef = useRef<THREE.InstancedMesh | null>(null);
  const songbirdRightWingRef = useRef<THREE.InstancedMesh | null>(null);

  const butterflyBodyGeo = useMemo(createButterflyBodyGeometry, []);
  const butterflyLeftWingGeo = useMemo(() => createButterflyWingGeometry(-1), []);
  const butterflyRightWingGeo = useMemo(() => createButterflyWingGeometry(1), []);

  const dragonflyBodyGeo = useMemo(createDragonflyBodyGeometry, []);
  const dragonflyLeftWingGeo = useMemo(() => createDragonflyWingGeometry(-1), []);
  const dragonflyRightWingGeo = useMemo(() => createDragonflyWingGeometry(1), []);

  const songbirdBodyGeo = useMemo(createSongbirdBodyGeometry, []);
  const songbirdLeftWingGeo = useMemo(() => createSongbirdWingGeometry(-1), []);
  const songbirdRightWingGeo = useMemo(() => createSongbirdWingGeometry(1), []);

  const butterflyBodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.04,
        flatShading: true,
      }),
    [],
  );

  const butterflyWingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.45,
        metalness: 0.05,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    [],
  );

  const dragonflyBodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.28,
        flatShading: true,
      }),
    [],
  );

  const dragonflyWingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e0faff',
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.12,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );

  const songbirdBodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.04,
        flatShading: true,
      }),
    [],
  );

  const songbirdWingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.05,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    [],
  );

  // Initialize deterministic per-instance colors once (zero per-frame allocations)
  useEffect(() => {
    const tint = new THREE.Color();

    const applyPalette = (
      mesh: THREE.InstancedMesh | null,
      count: number,
      palette: readonly string[],
    ): void => {
      if (!mesh) return;
      for (let i = 0; i < count; i += 1) {
        tint.set(palette[i % palette.length]);
        mesh.setColorAt(i, tint);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.count = 0;
    };

    applyPalette(butterflyBodyRef.current, MAX_LIVING_BUTTERFLIES, ['#ffffff']);
    applyPalette(butterflyLeftWingRef.current, MAX_LIVING_BUTTERFLIES, BUTTERFLY_TINT_PALETTE);
    applyPalette(butterflyRightWingRef.current, MAX_LIVING_BUTTERFLIES, BUTTERFLY_TINT_PALETTE);

    applyPalette(dragonflyBodyRef.current, MAX_LIVING_DRAGONFLIES, DRAGONFLY_TINT_PALETTE);
    applyPalette(dragonflyLeftWingRef.current, MAX_LIVING_DRAGONFLIES, ['#ffffff']);
    applyPalette(dragonflyRightWingRef.current, MAX_LIVING_DRAGONFLIES, ['#ffffff']);

    applyPalette(songbirdBodyRef.current, MAX_LIVING_SONGBIRDS, SONGBIRD_BODY_PALETTE);
    applyPalette(songbirdLeftWingRef.current, MAX_LIVING_SONGBIRDS, SONGBIRD_WING_PALETTE);
    applyPalette(songbirdRightWingRef.current, MAX_LIVING_SONGBIRDS, SONGBIRD_WING_PALETTE);
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingBiomeFaunaResources(
        butterflyBodyGeo,
        butterflyLeftWingGeo,
        butterflyRightWingGeo,
        dragonflyBodyGeo,
        dragonflyLeftWingGeo,
        dragonflyRightWingGeo,
        songbirdBodyGeo,
        songbirdLeftWingGeo,
        songbirdRightWingGeo,
        butterflyBodyMat,
        butterflyWingMat,
        dragonflyBodyMat,
        dragonflyWingMat,
        songbirdBodyMat,
        songbirdWingMat,
      );
    },
    [
      butterflyBodyGeo,
      butterflyLeftWingGeo,
      butterflyRightWingGeo,
      dragonflyBodyGeo,
      dragonflyLeftWingGeo,
      dragonflyRightWingGeo,
      songbirdBodyGeo,
      songbirdLeftWingGeo,
      songbirdRightWingGeo,
      butterflyBodyMat,
      butterflyWingMat,
      dragonflyBodyMat,
      dragonflyWingMat,
      songbirdBodyMat,
      songbirdWingMat,
    ],
  );

  useFrame((_, delta) => {
    if (stepSimulation && flow && moisture && forest) {
      stepLivingBiomeFauna(
        grid,
        flow,
        moisture,
        forest,
        fauna,
        delta,
        prefersReducedMotion ? REDUCED_MOTION_STEP_OPTIONS : undefined,
      );
    }

    const wingOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    const bfBody = butterflyBodyRef.current;
    if (bfBody) {
      bfBody.count = writeButterflyBodyMatrices(
        fauna,
        bfBody.instanceMatrix.array as Float32Array,
      );
      bfBody.instanceMatrix.needsUpdate = true;
    }

    const bfLeft = butterflyLeftWingRef.current;
    if (bfLeft) {
      bfLeft.count = writeButterflyWingMatrices(
        fauna,
        -1,
        bfLeft.instanceMatrix.array as Float32Array,
        wingOptions,
      );
      bfLeft.instanceMatrix.needsUpdate = true;
    }

    const bfRight = butterflyRightWingRef.current;
    if (bfRight) {
      bfRight.count = writeButterflyWingMatrices(
        fauna,
        1,
        bfRight.instanceMatrix.array as Float32Array,
        wingOptions,
      );
      bfRight.instanceMatrix.needsUpdate = true;
    }

    const dfBody = dragonflyBodyRef.current;
    if (dfBody) {
      dfBody.count = writeDragonflyBodyMatrices(
        fauna,
        dfBody.instanceMatrix.array as Float32Array,
      );
      dfBody.instanceMatrix.needsUpdate = true;
    }

    const dfLeft = dragonflyLeftWingRef.current;
    if (dfLeft) {
      dfLeft.count = writeDragonflyWingMatrices(
        fauna,
        -1,
        dfLeft.instanceMatrix.array as Float32Array,
        wingOptions,
      );
      dfLeft.instanceMatrix.needsUpdate = true;
    }

    const dfRight = dragonflyRightWingRef.current;
    if (dfRight) {
      dfRight.count = writeDragonflyWingMatrices(
        fauna,
        1,
        dfRight.instanceMatrix.array as Float32Array,
        wingOptions,
      );
      dfRight.instanceMatrix.needsUpdate = true;
    }

    const birdBody = songbirdBodyRef.current;
    if (birdBody) {
      birdBody.count = writeSongbirdBodyMatrices(
        fauna,
        birdBody.instanceMatrix.array as Float32Array,
      );
      birdBody.instanceMatrix.needsUpdate = true;
    }

    const birdLeft = songbirdLeftWingRef.current;
    if (birdLeft) {
      birdLeft.count = writeSongbirdWingMatrices(
        fauna,
        -1,
        birdLeft.instanceMatrix.array as Float32Array,
        wingOptions,
      );
      birdLeft.instanceMatrix.needsUpdate = true;
    }

    const birdRight = songbirdRightWingRef.current;
    if (birdRight) {
      birdRight.count = writeSongbirdWingMatrices(
        fauna,
        1,
        birdRight.instanceMatrix.array as Float32Array,
        wingOptions,
      );
      birdRight.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="living_biome_fauna_3d">
      <instancedMesh
        ref={butterflyBodyRef}
        args={[butterflyBodyGeo, butterflyBodyMat, MAX_LIVING_BUTTERFLIES]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={butterflyLeftWingRef}
        args={[butterflyLeftWingGeo, butterflyWingMat, MAX_LIVING_BUTTERFLIES]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={butterflyRightWingRef}
        args={[butterflyRightWingGeo, butterflyWingMat, MAX_LIVING_BUTTERFLIES]}
        frustumCulled={false}
      />

      <instancedMesh
        ref={dragonflyBodyRef}
        args={[dragonflyBodyGeo, dragonflyBodyMat, MAX_LIVING_DRAGONFLIES]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={dragonflyLeftWingRef}
        args={[dragonflyLeftWingGeo, dragonflyWingMat, MAX_LIVING_DRAGONFLIES]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={dragonflyRightWingRef}
        args={[dragonflyRightWingGeo, dragonflyWingMat, MAX_LIVING_DRAGONFLIES]}
        frustumCulled={false}
      />

      <instancedMesh
        ref={songbirdBodyRef}
        args={[songbirdBodyGeo, songbirdBodyMat, MAX_LIVING_SONGBIRDS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={songbirdLeftWingRef}
        args={[songbirdLeftWingGeo, songbirdWingMat, MAX_LIVING_SONGBIRDS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={songbirdRightWingRef}
        args={[songbirdRightWingGeo, songbirdWingMat, MAX_LIVING_SONGBIRDS]}
        frustumCulled={false}
        castShadow
      />
    </group>
  );
};

export default LivingBiomeFauna3D;
