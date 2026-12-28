import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import {
  CORAL_KIND_ANEMONE,
  CORAL_KIND_STAGHORN,
  disposeLivingCoralReefResources,
  type LivingCoralReefState,
  MAX_LIVING_KELP_FRONDS,
  MAX_LIVING_PLANKTON_MOTES,
  MAX_LIVING_REEF_CLUSTERS,
  stepLivingCoralReef,
  writeLivingCoralReefClusterMatrices,
  writeLivingKelpFrondMatrices,
  writeLivingPlanktonMoteMatrices,
} from '../utils/livingCoralReefEngine';

export interface LivingCoralReef3DProps {
  grid: LivingTerrainGrid;
  flow?: LivingWaterFlowState;
  coralReef: LivingCoralReefState;
  atmosphere?: LivingAtmosphereState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  scaleMultiplier?: number;
}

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
 * Builds a composite 3-part low-poly branching staghorn coral cluster:
 * (1) Porous calcareous base ring, (2) Branching main trunks, (3) Pale calcified tips.
 */
export function createStaghornCoralGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const baseDark: readonly [number, number, number] = [0.82, 0.78, 0.72];
  const coralBody: readonly [number, number, number] = [0.96, 0.44, 0.52];
  const coralTip: readonly [number, number, number] = [0.55, 0.95, 0.9];

  // Part 1: Basal calcification ring
  const padSides = 6;
  const padR = 0.42;
  const padH = 0.12;
  for (let i = 0; i < padSides; i += 1) {
    const a0 = (i / padSides) * Math.PI * 2;
    const a1 = ((i + 1) / padSides) * Math.PI * 2;
    const x0 = Math.cos(a0) * padR;
    const z0 = Math.sin(a0) * padR;
    const x1 = Math.cos(a1) * padR;
    const z1 = Math.sin(a1) * padR;

    pushColoredTriangle(
      positions, colors,
      x0, 0, z0, baseDark[0], baseDark[1], baseDark[2],
      0, padH, 0, coralBody[0], coralBody[1], coralBody[2],
      x1, 0, z1, baseDark[0], baseDark[1], baseDark[2],
    );
  }

  // Part 2: Branching horn structures (3 main branches radiating outwards and upwards)
  const branches = [
    { yaw: 0.2, tilt: 0.35, height: 0.65, radius: 0.08 },
    { yaw: 2.1, tilt: 0.28, height: 0.55, radius: 0.07 },
    { yaw: 4.2, tilt: 0.32, height: 0.72, radius: 0.085 },
    { yaw: 3.1, tilt: 0.12, height: 0.85, radius: 0.09 }, // central spine
  ];

  for (const b of branches) {
    const sides = 5;
    const topX = Math.sin(b.yaw) * Math.sin(b.tilt) * b.height;
    const topY = padH + Math.cos(b.tilt) * b.height;
    const topZ = Math.cos(b.yaw) * Math.sin(b.tilt) * b.height;

    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;

      const bx0 = Math.cos(a0) * b.radius;
      const bz0 = Math.sin(a0) * b.radius;
      const bx1 = Math.cos(a1) * b.radius;
      const bz1 = Math.sin(a1) * b.radius;

      // Lower trunk facet
      pushColoredTriangle(
        positions, colors,
        bx0, padH, bz0, coralBody[0], coralBody[1], coralBody[2],
        topX, topY, topZ, coralTip[0], coralTip[1], coralTip[2],
        bx1, padH, bz1, coralBody[0], coralBody[1], coralBody[2],
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a composite low-poly sea anemone & soft coral cluster with glowing tentacle ring.
 */
export function createSeaAnemoneClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const bodyViolet: readonly [number, number, number] = [0.65, 0.32, 0.88];
  const oralDiscCyan: readonly [number, number, number] = [0.22, 0.88, 0.94];
  const tentaclePink: readonly [number, number, number] = [0.98, 0.45, 0.72];

  // Cushion stalk
  const sides = 7;
  const stalkR = 0.28;
  const stalkH = 0.25;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * stalkR;
    const z0 = Math.sin(a0) * stalkR;
    const x1 = Math.cos(a1) * stalkR;
    const z1 = Math.sin(a1) * stalkR;

    // Body
    pushColoredTriangle(
      positions, colors,
      x0, 0, z0, bodyViolet[0], bodyViolet[1], bodyViolet[2],
      0, stalkH, 0, oralDiscCyan[0], oralDiscCyan[1], oralDiscCyan[2],
      x1, 0, z1, bodyViolet[0], bodyViolet[1], bodyViolet[2],
    );

    // Radiating tentacles
    const tentacleTipX = Math.cos((a0 + a1) * 0.5) * (stalkR * 1.6);
    const tentacleTipY = stalkH + 0.16;
    const tentacleTipZ = Math.sin((a0 + a1) * 0.5) * (stalkR * 1.6);

    pushColoredTriangle(
      positions, colors,
      x0, stalkH, z0, oralDiscCyan[0], oralDiscCyan[1], oralDiscCyan[2],
      tentacleTipX, tentacleTipY, tentacleTipZ, tentaclePink[0], tentaclePink[1], tentaclePink[2],
      x1, stalkH, z1, oralDiscCyan[0], oralDiscCyan[1], oralDiscCyan[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a wavy segmented kelp blade geometry rooted at y = 0.
 */
export function createKelpFrondGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const rootGreen: readonly [number, number, number] = [0.08, 0.42, 0.25];
  const midGreen: readonly [number, number, number] = [0.12, 0.65, 0.35];
  const tipAmber: readonly [number, number, number] = [0.45, 0.78, 0.28];

  const segments = 4;
  const segHeight = 0.35;
  const halfBladeWidth = 0.08;

  let prevY = 0;
  let prevOffset = 0;

  for (let s = 0; s < segments; s += 1) {
    const nextY = prevY + segHeight;
    const wave = (s % 2 === 0 ? 1 : -1) * 0.06;
    const nextOffset = prevOffset + wave;

    const t0 = s / segments;
    const t1 = (s + 1) / segments;

    const c0r = rootGreen[0] * (1 - t0) + midGreen[0] * t0;
    const c0g = rootGreen[1] * (1 - t0) + midGreen[1] * t0;
    const c0b = rootGreen[2] * (1 - t0) + midGreen[2] * t0;

    const c1r = midGreen[0] * (1 - t1) + tipAmber[0] * t1;
    const c1g = midGreen[1] * (1 - t1) + tipAmber[1] * t1;
    const c1b = midGreen[2] * (1 - t1) + tipAmber[2] * t1;

    // Front facet
    pushColoredTriangle(
      positions, colors,
      prevOffset - halfBladeWidth, prevY, 0, c0r, c0g, c0b,
      nextOffset - halfBladeWidth * 0.8, nextY, 0, c1r, c1g, c1b,
      prevOffset + halfBladeWidth, prevY, 0, c0r, c0g, c0b,
    );
    pushColoredTriangle(
      positions, colors,
      prevOffset + halfBladeWidth, prevY, 0, c0r, c0g, c0b,
      nextOffset - halfBladeWidth * 0.8, nextY, 0, c1r, c1g, c1b,
      nextOffset + halfBladeWidth * 0.8, nextY, 0, c1r, c1g, c1b,
    );

    prevY = nextY;
    prevOffset = nextOffset;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a low-poly glowing plankton / marine mote geometry.
 */
export function createPlanktonMoteGeometry(): THREE.BufferGeometry {
  const geom = new THREE.OctahedronGeometry(0.06, 0);
  return geom;
}

export const LivingCoralReef3D: React.FC<LivingCoralReef3DProps> = ({
  grid,
  flow,
  coralReef,
  atmosphere,
  stepSimulation = true,
  prefersReducedMotion = false,
  scaleMultiplier = 1,
}) => {
  const staghornMeshRef = useRef<THREE.InstancedMesh>(null);
  const anemoneMeshRef = useRef<THREE.InstancedMesh>(null);
  const kelpMeshRef = useRef<THREE.InstancedMesh>(null);
  const planktonMeshRef = useRef<THREE.InstancedMesh>(null);

  // Procedural geometries
  const staghornGeo = useMemo(() => createStaghornCoralGeometry(), []);
  const anemoneGeo = useMemo(() => createSeaAnemoneClusterGeometry(), []);
  const kelpGeo = useMemo(() => createKelpFrondGeometry(), []);
  const planktonGeo = useMemo(() => createPlanktonMoteGeometry(), []);

  // Shared PBR materials
  const reefMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.08,
      flatShading: true,
    });
  }, []);

  const kelpMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.04,
      side: THREE.DoubleSide,
      flatShading: true,
    });
  }, []);

  const planktonMat = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: '#6bbab2',
      transparent: true,
      opacity: 0.52,
      blending: THREE.NormalBlending,
      depthWrite: false,
      toneMapped: true,
    });
  }, []);

  // Ensure full disposal on unmount
  useEffect(() => {
    return () => {
      disposeLivingCoralReefResources([
        staghornGeo,
        anemoneGeo,
        kelpGeo,
        planktonGeo,
        reefMat,
        kelpMat,
        planktonMat,
      ]);
    };
  }, [staghornGeo, anemoneGeo, kelpGeo, planktonGeo, reefMat, kelpMat, planktonMat]);

  const stepOptionsRef = useRef({
    atmosphere,
    prefersReducedMotion,
  });
  stepOptionsRef.current.atmosphere = atmosphere;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const writeOptionsRef = useRef({
    prefersReducedMotion,
    scaleMultiplier,
  });
  writeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  writeOptionsRef.current.scaleMultiplier = scaleMultiplier;

  // Render loop with zero heap allocation
  useFrame((_, delta) => {
    const staghorn = staghornMeshRef.current;
    const anemone = anemoneMeshRef.current;
    const kelp = kelpMeshRef.current;
    const plankton = planktonMeshRef.current;

    if (!coralReef || !coralReef.enabled) {
      if (staghorn && staghorn.count !== 0) staghorn.count = 0;
      if (anemone && anemone.count !== 0) anemone.count = 0;
      if (kelp && kelp.count !== 0) kelp.count = 0;
      if (plankton && plankton.count !== 0) plankton.count = 0;
      return;
    }

    if (stepSimulation) {
      stepLivingCoralReef(grid, flow, coralReef, delta, stepOptionsRef.current);
    }

    const writeOptions = writeOptionsRef.current;

    // 1. Staghorn clusters
    if (staghorn) {
      const written = writeLivingCoralReefClusterMatrices(
        grid,
        coralReef,
        staghorn.instanceMatrix.array as Float32Array,
        CORAL_KIND_STAGHORN,
        writeOptions,
      );
      staghorn.count = written;
      staghorn.instanceMatrix.needsUpdate = true;
    }

    // 2. Anemone & soft polyp clusters
    if (anemone) {
      const written = writeLivingCoralReefClusterMatrices(
        grid,
        coralReef,
        anemone.instanceMatrix.array as Float32Array,
        CORAL_KIND_ANEMONE,
        writeOptions,
      );
      anemone.count = written;
      anemone.instanceMatrix.needsUpdate = true;
    }

    // 3. Kelp fronds
    if (kelp) {
      const written = writeLivingKelpFrondMatrices(
        grid,
        coralReef,
        kelp.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      kelp.count = written;
      kelp.instanceMatrix.needsUpdate = true;
    }

    // 4. Plankton motes
    if (plankton) {
      const written = writeLivingPlanktonMoteMatrices(
        coralReef,
        plankton.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      plankton.count = written;
      plankton.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="living-coral-reef-root">
      <instancedMesh
        ref={staghornMeshRef}
        args={[staghornGeo, reefMat, MAX_LIVING_REEF_CLUSTERS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={anemoneMeshRef}
        args={[anemoneGeo, reefMat, MAX_LIVING_REEF_CLUSTERS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={kelpMeshRef}
        args={[kelpGeo, kelpMat, MAX_LIVING_KELP_FRONDS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={planktonMeshRef}
        args={[planktonGeo, planktonMat, MAX_LIVING_PLANKTON_MOTES]}
        frustumCulled={false}
      />
    </group>
  );
};

export default LivingCoralReef3D;
