import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingStormAuroraState } from '../utils/livingStormAuroraEngine';
import {
  disposeLivingVolcanismResources,
  type LivingTectonicVolcanismState,
  MAX_LIVING_LAVA_TONGUES,
  MAX_LIVING_VOLCANIC_EMBERS,
  MAX_LIVING_VOLCANIC_VENTS,
  stepLivingTectonicVolcanism,
  writeLivingLavaFlowMatrices,
  writeLivingVolcanicConeMatrices,
  writeLivingVolcanicEmberMatrices,
} from '../utils/livingTectonicVolcanismEngine';

export interface LivingTectonicVolcanism3DProps {
  grid: LivingTerrainGrid;
  volcanism: LivingTectonicVolcanismState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  snow?: LivingSnowAccumulationState;
  geothermal?: LivingGeothermalVentsState;
  stormAurora?: LivingStormAuroraState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  scaleMultiplier?: number;
}

const CONE_TINT_PALETTE = [
  '#e7e5e4',
  '#d6d3d1',
  '#f5f5f4',
  '#c7c2bd',
] as const;

const LAVA_TINT_PALETTE = [
  '#ff7b39',
  '#ff5a1f',
  '#ff9f43',
  '#ff4d24',
  '#ffb142',
] as const;

const EMBER_TINT_PALETTE = [
  '#ffb74d',
  '#ff7043',
  '#ffd54f',
  '#ff8a65',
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
 * Builds a composite 3-part low-poly basalt volcanic cone caldera pivoted flush at y >= 0:
 * (1) Dark basaltic lower apron, (2) Scorched scoria cone flank & jagged crater rim,
 * (3) Recessed incandescent magma throat floor.
 */
export function createVolcanicConeCalderaGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 10;

  const basaltBase: readonly [number, number, number] = [0.15, 0.15, 0.18];
  const scoriaMid: readonly [number, number, number] = [0.26, 0.2, 0.2];
  const rimChar: readonly [number, number, number] = [0.42, 0.22, 0.16];
  const magmaEdge: readonly [number, number, number] = [0.95, 0.34, 0.08];
  const magmaCore: readonly [number, number, number] = [1.0, 0.78, 0.24];

  const outerR = 1.12;
  const midR = 0.82;
  const rimR = 0.5;
  const throatR = 0.35;

  const midY = 0.44;
  const rimY = 1.06;
  const throatY = 0.68;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const j0 = 0.92 + 0.13 * Math.sin(a0 * 3 + 0.4);
    const j1 = 0.92 + 0.13 * Math.sin(a1 * 3 + 0.4);

    const ox0 = Math.cos(a0) * outerR * j0;
    const oz0 = Math.sin(a0) * outerR * j0;
    const ox1 = Math.cos(a1) * outerR * j1;
    const oz1 = Math.sin(a1) * outerR * j1;

    const mx0 = Math.cos(a0) * midR * j0;
    const mz0 = Math.sin(a0) * midR * j0;
    const mx1 = Math.cos(a1) * midR * j1;
    const mz1 = Math.sin(a1) * midR * j1;

    const rx0 = Math.cos(a0) * rimR * (0.94 + 0.1 * Math.cos(a0 * 2));
    const rz0 = Math.sin(a0) * rimR * (0.94 + 0.1 * Math.cos(a0 * 2));
    const rx1 = Math.cos(a1) * rimR * (0.94 + 0.1 * Math.cos(a1 * 2));
    const rz1 = Math.sin(a1) * rimR * (0.94 + 0.1 * Math.cos(a1 * 2));

    const tx0 = Math.cos(a0) * throatR;
    const tz0 = Math.sin(a0) * throatR;
    const tx1 = Math.cos(a1) * throatR;
    const tz1 = Math.sin(a1) * throatR;

    const ry0 = rimY * (0.9 + 0.14 * Math.sin(a0 * 2 + 0.7));
    const ry1 = rimY * (0.9 + 0.14 * Math.sin(a1 * 2 + 0.7));

    // Part 1: Basalt outer skirt
    pushColoredTriangle(
      positions, colors,
      ox0, 0, oz0, basaltBase[0], basaltBase[1], basaltBase[2],
      mx0, midY, mz0, scoriaMid[0], scoriaMid[1], scoriaMid[2],
      ox1, 0, oz1, basaltBase[0], basaltBase[1], basaltBase[2],
    );
    pushColoredTriangle(
      positions, colors,
      ox1, 0, oz1, basaltBase[0], basaltBase[1], basaltBase[2],
      mx0, midY, mz0, scoriaMid[0], scoriaMid[1], scoriaMid[2],
      mx1, midY, mz1, scoriaMid[0], scoriaMid[1], scoriaMid[2],
    );

    // Part 2: Upper scoria cone to jagged crater rim
    pushColoredTriangle(
      positions, colors,
      mx0, midY, mz0, scoriaMid[0], scoriaMid[1], scoriaMid[2],
      rx0, ry0, rz0, rimChar[0], rimChar[1], rimChar[2],
      mx1, midY, mz1, scoriaMid[0], scoriaMid[1], scoriaMid[2],
    );
    pushColoredTriangle(
      positions, colors,
      mx1, midY, mz1, scoriaMid[0], scoriaMid[1], scoriaMid[2],
      rx0, ry0, rz0, rimChar[0], rimChar[1], rimChar[2],
      rx1, ry1, rz1, rimChar[0], rimChar[1], rimChar[2],
    );

    // Inner crater throat wall
    pushColoredTriangle(
      positions, colors,
      rx0, ry0, rz0, rimChar[0], rimChar[1], rimChar[2],
      tx0, throatY, tz0, magmaEdge[0], magmaEdge[1], magmaEdge[2],
      rx1, ry1, rz1, rimChar[0], rimChar[1], rimChar[2],
    );
    pushColoredTriangle(
      positions, colors,
      rx1, ry1, rz1, rimChar[0], rimChar[1], rimChar[2],
      tx0, throatY, tz0, magmaEdge[0], magmaEdge[1], magmaEdge[2],
      tx1, throatY, tz1, magmaEdge[0], magmaEdge[1], magmaEdge[2],
    );

    // Part 3: Recessed glowing magma crater dome
    pushColoredTriangle(
      positions, colors,
      tx0, throatY, tz0, magmaEdge[0], magmaEdge[1], magmaEdge[2],
      0, throatY + 0.08, 0, magmaCore[0], magmaCore[1], magmaCore[2],
      tx1, throatY, tz1, magmaEdge[0], magmaEdge[1], magmaEdge[2],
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
 * Builds a beveled multi-segment glowing molten lava tongue pivoted at y >= 0,
 * oriented along +X with cooled dark crust margins and incandescent core spine.
 */
export function createMoltenLavaTongueGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const crustEdge: readonly [number, number, number] = [0.3, 0.13, 0.1];
  const lavaMid: readonly [number, number, number] = [0.96, 0.34, 0.07];
  const lavaCore: readonly [number, number, number] = [1.0, 0.82, 0.25];

  const stations: ReadonlyArray<readonly [number, number, number]> = [
    [-0.56, 0.34, 0.22],
    [-0.2, 0.48, 0.34],
    [0.18, 0.44, 0.31],
    [0.54, 0.26, 0.2],
    [0.78, 0.09, 0.08],
  ];

  for (let i = 0; i < stations.length - 1; i += 1) {
    const [x0, w0, h0] = stations[i];
    const [x1, w1, h1] = stations[i + 1];

    // Left crust slope -> glowing spine
    pushColoredTriangle(
      positions, colors,
      x0, 0.01, -w0, crustEdge[0], crustEdge[1], crustEdge[2],
      x0, h0, 0, lavaCore[0], lavaCore[1], lavaCore[2],
      x1, 0.01, -w1, crustEdge[0], crustEdge[1], crustEdge[2],
    );
    pushColoredTriangle(
      positions, colors,
      x1, 0.01, -w1, crustEdge[0], crustEdge[1], crustEdge[2],
      x0, h0, 0, lavaCore[0], lavaCore[1], lavaCore[2],
      x1, h1, 0, lavaMid[0], lavaMid[1], lavaMid[2],
    );

    // Right crust slope -> glowing spine
    pushColoredTriangle(
      positions, colors,
      x0, h0, 0, lavaCore[0], lavaCore[1], lavaCore[2],
      x0, 0.01, w0, crustEdge[0], crustEdge[1], crustEdge[2],
      x1, h1, 0, lavaMid[0], lavaMid[1], lavaMid[2],
    );
    pushColoredTriangle(
      positions, colors,
      x1, h1, 0, lavaMid[0], lavaMid[1], lavaMid[2],
      x0, 0.01, w0, crustEdge[0], crustEdge[1], crustEdge[2],
      x1, 0.01, w1, crustEdge[0], crustEdge[1], crustEdge[2],
    );
  }

  // Rear tail cap
  const [xStart, wStart, hStart] = stations[0];
  pushColoredTriangle(
    positions, colors,
    xStart - 0.16, 0.01, 0, lavaMid[0], lavaMid[1], lavaMid[2],
    xStart, hStart, 0, lavaCore[0], lavaCore[1], lavaCore[2],
    xStart, 0.01, -wStart, crustEdge[0], crustEdge[1], crustEdge[2],
  );
  pushColoredTriangle(
    positions, colors,
    xStart - 0.16, 0.01, 0, lavaMid[0], lavaMid[1], lavaMid[2],
    xStart, 0.01, wStart, crustEdge[0], crustEdge[1], crustEdge[2],
    xStart, hStart, 0, lavaCore[0], lavaCore[1], lavaCore[2],
  );

  // Forward snout cap
  const [xEnd, wEnd, hEnd] = stations[stations.length - 1];
  pushColoredTriangle(
    positions, colors,
    xEnd, hEnd, 0, lavaMid[0], lavaMid[1], lavaMid[2],
    xEnd + 0.14, 0.01, 0, crustEdge[0], crustEdge[1], crustEdge[2],
    xEnd, 0.01, -wEnd, crustEdge[0], crustEdge[1], crustEdge[2],
  );
  pushColoredTriangle(
    positions, colors,
    xEnd, hEnd, 0, lavaMid[0], lavaMid[1], lavaMid[2],
    xEnd, 0.01, wEnd, crustEdge[0], crustEdge[1], crustEdge[2],
    xEnd + 0.14, 0.01, 0, crustEdge[0], crustEdge[1], crustEdge[2],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a composite faceted volcanic ember & rising ash spark octa-prism pivoted at y >= 0.
 */
export function createVolcanicEmberPlumeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 6;

  const emberHot: readonly [number, number, number] = [1.0, 0.82, 0.3];
  const emberMid: readonly [number, number, number] = [0.98, 0.4, 0.12];
  const ashTip: readonly [number, number, number] = [0.35, 0.24, 0.22];

  const r = 0.24;
  const midY = 0.26;
  const topY = 0.58;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;

    pushColoredTriangle(
      positions, colors,
      0, 0, 0, emberHot[0], emberHot[1], emberHot[2],
      x1, midY, z1, emberMid[0], emberMid[1], emberMid[2],
      x0, midY, z0, emberMid[0], emberMid[1], emberMid[2],
    );
    pushColoredTriangle(
      positions, colors,
      x0, midY, z0, emberMid[0], emberMid[1], emberMid[2],
      x1, midY, z1, emberMid[0], emberMid[1], emberMid[2],
      0, topY, 0, ashTip[0], ashTip[1], ashTip[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingTectonicVolcanism3D: React.FC<LivingTectonicVolcanism3DProps> = ({
  grid,
  volcanism,
  flow,
  moisture,
  snow,
  geothermal,
  stormAurora,
  stepSimulation = false,
  prefersReducedMotion = false,
  scaleMultiplier = 1,
}) => {
  const coneMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const lavaMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const emberMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const magmaLightRef = useRef<THREE.PointLight | null>(null);

  const coneGeo = useMemo(() => createVolcanicConeCalderaGeometry(), []);
  const lavaGeo = useMemo(() => createMoltenLavaTongueGeometry(), []);
  const emberGeo = useMemo(() => createVolcanicEmberPlumeGeometry(), []);

  // Distinct PBR roughness/metalness across basalt cones, molten lava, and incandescent embers
  const coneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.08,
        flatShading: true,
      }),
    [],
  );

  const lavaMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        emissive: '#e04f1a',
        emissiveIntensity: 0.56,
        roughness: 0.32,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        flatShading: true,
      }),
    [],
  );

  const emberMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        blending: THREE.NormalBlending,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance tints once on mount
  useEffect(() => {
    const tint = new THREE.Color();

    const cones = coneMeshRef.current;
    if (cones) {
      for (let i = 0; i < MAX_LIVING_VOLCANIC_VENTS; i += 1) {
        tint.set(CONE_TINT_PALETTE[i % CONE_TINT_PALETTE.length]);
        cones.setColorAt(i, tint);
      }
      if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
      cones.count = 0;
    }

    const lavas = lavaMeshRef.current;
    if (lavas) {
      for (let i = 0; i < MAX_LIVING_LAVA_TONGUES; i += 1) {
        tint.set(LAVA_TINT_PALETTE[i % LAVA_TINT_PALETTE.length]);
        lavas.setColorAt(i, tint);
      }
      if (lavas.instanceColor) lavas.instanceColor.needsUpdate = true;
      lavas.count = 0;
    }

    const embers = emberMeshRef.current;
    if (embers) {
      for (let i = 0; i < MAX_LIVING_VOLCANIC_EMBERS; i += 1) {
        tint.set(EMBER_TINT_PALETTE[i % EMBER_TINT_PALETTE.length]);
        embers.setColorAt(i, tint);
      }
      if (embers.instanceColor) embers.instanceColor.needsUpdate = true;
      embers.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingVolcanismResources(
        coneGeo,
        lavaGeo,
        emberGeo,
        coneMat,
        lavaMat,
        emberMat,
      );
    },
    [coneGeo, lavaGeo, emberGeo, coneMat, lavaMat, emberMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    moisture: moisture ?? null,
    snow: snow ?? null,
    geothermal: geothermal ?? null,
    stormAurora: stormAurora ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.stormAurora = stormAurora ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const writeOptionsRef = useRef({
    prefersReducedMotion,
    scaleMultiplier,
  });
  writeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  writeOptionsRef.current.scaleMultiplier = scaleMultiplier;

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingTectonicVolcanism(grid, volcanism, delta, stepOptionsRef.current);
    }

    const writeOptions = writeOptionsRef.current;

    const cones = coneMeshRef.current;
    if (cones) {
      cones.count = writeLivingVolcanicConeMatrices(
        grid,
        volcanism,
        cones.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      cones.instanceMatrix.needsUpdate = true;
    }

    const lavas = lavaMeshRef.current;
    if (lavas) {
      lavas.count = writeLivingLavaFlowMatrices(
        grid,
        volcanism,
        lavas.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      lavas.instanceMatrix.needsUpdate = true;
    }

    const embers = emberMeshRef.current;
    if (embers) {
      embers.count = writeLivingVolcanicEmberMatrices(
        volcanism,
        embers.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      embers.instanceMatrix.needsUpdate = true;
    }

    const magmaLight = magmaLightRef.current;
    if (magmaLight) {
      if (!volcanism.enabled || volcanism.magmaGlowIntensity01 <= 0.05) {
        magmaLight.intensity = 0;
      } else {
        magmaLight.position.set(
          volcanism.magmaGlowWorldX,
          volcanism.magmaGlowWorldY,
          volcanism.magmaGlowWorldZ,
        );
        const flicker = prefersReducedMotion
          ? 1
          : 0.92 + Math.sin(volcanism.elapsedSimTime * 4.5) * 0.1;
        magmaLight.intensity = volcanism.magmaGlowIntensity01 * 4.2 * flicker;
      }
    }
  });

  return (
    <group name="living_tectonic_volcanism_3d">
      <pointLight
        ref={magmaLightRef}
        color="#e86f33"
        intensity={0}
        distance={12}
        decay={2}
      />
      <instancedMesh
        ref={coneMeshRef}
        args={[coneGeo, coneMat, MAX_LIVING_VOLCANIC_VENTS]}
        castShadow
        receiveShadow
        frustumCulled={false}
        renderOrder={3}
      />
      <instancedMesh
        ref={lavaMeshRef}
        args={[lavaGeo, lavaMat, MAX_LIVING_LAVA_TONGUES]}
        receiveShadow
        frustumCulled={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={emberMeshRef}
        args={[emberGeo, emberMat, MAX_LIVING_VOLCANIC_EMBERS]}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  );
};

export default LivingTectonicVolcanism3D;
