import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingAeolianWindState } from '../utils/livingAeolianWindEngine';
import type { LivingWeatherCloudsState } from '../utils/livingWeatherCloudsEngine';
import {
  disposeLivingStormAuroraResources,
  type LivingStormAuroraState,
  MAX_LIVING_AURORA_CURTAINS,
  MAX_LIVING_LIGHTNING_BOLTS,
  MAX_LIVING_STRIKE_RINGS,
  stepLivingStormAurora,
  writeLivingAuroraCurtainMatrices,
  writeLivingLightningBoltMatrices,
  writeLivingStrikeRingMatrices,
} from '../utils/livingStormAuroraEngine';

export interface LivingStormAurora3DProps {
  grid: LivingTerrainGrid;
  stormAurora: LivingStormAuroraState;
  atmosphere?: LivingAtmosphereState;
  weather?: LivingWeatherCloudsState;
  aeolian?: LivingAeolianWindState;
  geothermal?: LivingGeothermalVentsState;
  snow?: LivingSnowAccumulationState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const BOLT_TINT_PALETTE = [
  '#e0f7ff',
  '#c4f1ff',
  '#d8ccff',
  '#ffffff',
] as const;

const RING_TINT_PALETTE = [
  '#7ae8ff',
  '#a5b4fc',
  '#67e8f9',
  '#c4b5fd',
] as const;

const AURORA_TINT_PALETTE = [
  '#34f5c5',
  '#22d3ee',
  '#4ade80',
  '#a78bfa',
  '#2dd4bf',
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

function appendBoltSegment(
  positions: number[],
  colors: number[],
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  radius0: number,
  radius1: number,
  colA: readonly [number, number, number],
  colB: readonly [number, number, number],
): void {
  // Orthogonal crossed ribbon pair so the lightning bolt reads brightly from all camera angles
  pushColoredTriangle(
    positions, colors,
    x0 - radius0, y0, z0, colA[0], colA[1], colA[2],
    x0 + radius0, y0, z0, colA[0], colA[1], colA[2],
    x1 + radius1, y1, z1, colB[0], colB[1], colB[2],
  );
  pushColoredTriangle(
    positions, colors,
    x0 - radius0, y0, z0, colA[0], colA[1], colA[2],
    x1 + radius1, y1, z1, colB[0], colB[1], colB[2],
    x1 - radius1, y1, z1, colB[0], colB[1], colB[2],
  );

  pushColoredTriangle(
    positions, colors,
    x0, y0, z0 - radius0, colA[0], colA[1], colA[2],
    x0, y0, z0 + radius0, colA[0], colA[1], colA[2],
    x1, y1, z1 + radius1, colB[0], colB[1], colB[2],
  );
  pushColoredTriangle(
    positions, colors,
    x0, y0, z0 - radius0, colA[0], colA[1], colA[2],
    x1, y1, z1 + radius1, colB[0], colB[1], colB[2],
    x1, y1, z1 - radius1, colB[0], colB[1], colB[2],
  );
}

/**
 * Builds a composite forked jagged lightning bolt geometry normalized from y = 0 (ground strike)
 * up to y = 1.0 (storm cloud base), with a luminous white-cyan trunk and twin forked branches.
 */
export function createStormLightningBoltGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const cloudCol: readonly [number, number, number] = [0.68, 0.74, 1.0];
  const coreCol: readonly [number, number, number] = [0.95, 0.99, 1.0];
  const tipCol: readonly [number, number, number] = [0.55, 0.93, 1.0];

  const trunkNodes: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.0, 0.0, 0.0, 0.05],
    [0.14, 0.17, -0.06, 0.08],
    [-0.12, 0.34, 0.09, 0.1],
    [0.18, 0.52, 0.04, 0.12],
    [-0.08, 0.71, -0.11, 0.14],
    [0.09, 0.86, 0.05, 0.16],
    [0.0, 1.0, 0.0, 0.18],
  ];

  for (let i = 0; i < trunkNodes.length - 1; i += 1) {
    const [x0, y0, z0, r0] = trunkNodes[i];
    const [x1, y1, z1, r1] = trunkNodes[i + 1];
    const colA = i === 0 ? tipCol : coreCol;
    const colB = i === trunkNodes.length - 2 ? cloudCol : coreCol;
    appendBoltSegment(positions, colors, x0, y0, z0, x1, y1, z1, r0, r1, colA, colB);
  }

  // Secondary forked branch A (right-mid)
  appendBoltSegment(positions, colors, 0.18, 0.52, 0.04, 0.44, 0.37, 0.18, 0.075, 0.045, coreCol, tipCol);
  appendBoltSegment(positions, colors, 0.44, 0.37, 0.18, 0.56, 0.21, 0.09, 0.045, 0.018, tipCol, cloudCol);

  // Secondary forked branch B (left-upper)
  appendBoltSegment(positions, colors, -0.08, 0.71, -0.11, -0.39, 0.55, -0.24, 0.08, 0.045, coreCol, tipCol);
  appendBoltSegment(positions, colors, -0.39, 0.55, -0.24, -0.52, 0.38, -0.14, 0.045, 0.018, tipCol, cloudCol);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a grounded double-concentric electric shockwave & fulgurite spark crown
 * pivoted flush at y >= 0 for zero Z-fighting on strike sites.
 */
export function createLightningGroundRingGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 12;

  const innerCore: readonly [number, number, number] = [0.94, 0.99, 1.0];
  const outerArc: readonly [number, number, number] = [0.56, 0.72, 1.0];

  const rings: ReadonlyArray<readonly [number, number, number]> = [
    [0.24, 0.44, 0.06],
    [0.64, 0.94, 0.025],
  ];

  for (let r = 0; r < rings.length; r += 1) {
    const [rIn, rOut, lipY] = rings[r];
    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;

      const ix0 = Math.cos(a0) * rIn;
      const iz0 = Math.sin(a0) * rIn;
      const ix1 = Math.cos(a1) * rIn;
      const iz1 = Math.sin(a1) * rIn;

      const ox0 = Math.cos(a0) * rOut;
      const oz0 = Math.sin(a0) * rOut;
      const ox1 = Math.cos(a1) * rOut;
      const oz1 = Math.sin(a1) * rOut;

      pushColoredTriangle(
        positions, colors,
        ix0, lipY, iz0, innerCore[0], innerCore[1], innerCore[2],
        ox0, 0.004, oz0, outerArc[0], outerArc[1], outerArc[2],
        ix1, lipY, iz1, innerCore[0], innerCore[1], innerCore[2],
      );
      pushColoredTriangle(
        positions, colors,
        ix1, lipY, iz1, innerCore[0], innerCore[1], innerCore[2],
        ox0, 0.004, oz0, outerArc[0], outerArc[1], outerArc[2],
        ox1, 0.004, oz1, outerArc[0], outerArc[1], outerArc[2],
      );
    }
  }

  // Upward radiating electric spark needles around ring perimeter
  const sparkCount = 6;
  for (let i = 0; i < sparkCount; i += 1) {
    const a = (i / sparkCount) * Math.PI * 2;
    const da = 0.14;
    const baseR = 0.42;
    const tipR = 0.62;
    pushColoredTriangle(
      positions, colors,
      Math.cos(a - da) * baseR, 0.01, Math.sin(a - da) * baseR, outerArc[0], outerArc[1], outerArc[2],
      Math.cos(a) * tipR, 0.36, Math.sin(a) * tipR, innerCore[0], innerCore[1], innerCore[2],
      Math.cos(a + da) * baseR, 0.01, Math.sin(a + da) * baseR, outerArc[0], outerArc[1], outerArc[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function appendAuroraCurtainStrip(
  positions: number[],
  colors: number[],
  zOffset: number,
  phaseOffset: number,
  ampZ: number,
): void {
  const segments = 10;
  const emeraldBase: readonly [number, number, number] = [0.22, 0.96, 0.72];
  const cyanMid: readonly [number, number, number] = [0.24, 0.84, 0.98];
  const violetCrown: readonly [number, number, number] = [0.64, 0.44, 0.98];

  for (let i = 0; i < segments; i += 1) {
    const u0 = -1 + (i / segments) * 2;
    const u1 = -1 + ((i + 1) / segments) * 2;

    const x0 = u0 * 1.1;
    const x1 = u1 * 1.1;

    const z0 = zOffset + Math.sin(u0 * Math.PI * 1.6 + phaseOffset) * ampZ;
    const z1 = zOffset + Math.sin(u1 * Math.PI * 1.6 + phaseOffset) * ampZ;

    const arch0 = 1 - u0 * u0 * 0.28;
    const arch1 = 1 - u1 * u1 * 0.28;

    const yBot0 = -0.35 + u0 * u0 * 0.14;
    const yBot1 = -0.35 + u1 * u1 * 0.14;
    const yMid0 = 0.28 * arch0;
    const yMid1 = 0.28 * arch1;
    const yTop0 = 1.02 * arch0;
    const yTop1 = 1.02 * arch1;

    // Lower emerald -> mid cyan band
    pushColoredTriangle(
      positions, colors,
      x0, yBot0, z0, emeraldBase[0], emeraldBase[1], emeraldBase[2],
      x1, yBot1, z1, emeraldBase[0], emeraldBase[1], emeraldBase[2],
      x0, yMid0, z0 * 0.85, cyanMid[0], cyanMid[1], cyanMid[2],
    );
    pushColoredTriangle(
      positions, colors,
      x1, yBot1, z1, emeraldBase[0], emeraldBase[1], emeraldBase[2],
      x1, yMid1, z1 * 0.85, cyanMid[0], cyanMid[1], cyanMid[2],
      x0, yMid0, z0 * 0.85, cyanMid[0], cyanMid[1], cyanMid[2],
    );

    // Mid cyan -> upper violet crown band
    pushColoredTriangle(
      positions, colors,
      x0, yMid0, z0 * 0.85, cyanMid[0], cyanMid[1], cyanMid[2],
      x1, yMid1, z1 * 0.85, cyanMid[0], cyanMid[1], cyanMid[2],
      x0, yTop0, z0 * 0.65, violetCrown[0], violetCrown[1], violetCrown[2],
    );
    pushColoredTriangle(
      positions, colors,
      x1, yMid1, z1 * 0.85, cyanMid[0], cyanMid[1], cyanMid[2],
      x1, yTop1, z1 * 0.65, violetCrown[0], violetCrown[1], violetCrown[2],
      x0, yTop0, z0 * 0.65, violetCrown[0], violetCrown[1], violetCrown[2],
    );
  }
}

/**
 * Builds a composite multi-layered pleated aurora borealis curtain geometry with
 * emerald-cyan-violet vertical spectral gradient across twin offset ribbons.
 */
export function createAuroraRibbonCurtainGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  appendAuroraCurtainStrip(positions, colors, -0.18, 0, 0.34);
  appendAuroraCurtainStrip(positions, colors, 0.22, 1.35, 0.28);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingStormAurora3D: React.FC<LivingStormAurora3DProps> = ({
  grid,
  stormAurora,
  atmosphere,
  weather,
  aeolian,
  geothermal,
  snow,
  stepSimulation = false,
  prefersReducedMotion = false,
}) => {
  const boltMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ringMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const auroraMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const flashLightRef = useRef<THREE.PointLight | null>(null);

  const boltGeo = useMemo(() => createStormLightningBoltGeometry(), []);
  const ringGeo = useMemo(() => createLightningGroundRingGeometry(), []);
  const auroraGeo = useMemo(() => createAuroraRibbonCurtainGeometry(), []);

  // Distinct PBR roughness/metalness + emissive properties across lightning, rings, and aurora curtains
  const boltMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  const ringMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        emissive: '#38bdf8',
        emissiveIntensity: 0.38,
        roughness: 0.28,
        metalness: 0.25,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        flatShading: true,
      }),
    [],
  );

  const auroraMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance tints once on mount (zero GC in render loop)
  useEffect(() => {
    const tint = new THREE.Color();

    const bolts = boltMeshRef.current;
    if (bolts) {
      for (let i = 0; i < MAX_LIVING_LIGHTNING_BOLTS; i += 1) {
        tint.set(BOLT_TINT_PALETTE[i % BOLT_TINT_PALETTE.length]);
        bolts.setColorAt(i, tint);
      }
      if (bolts.instanceColor) bolts.instanceColor.needsUpdate = true;
      bolts.count = 0;
    }

    const rings = ringMeshRef.current;
    if (rings) {
      for (let i = 0; i < MAX_LIVING_STRIKE_RINGS; i += 1) {
        tint.set(RING_TINT_PALETTE[i % RING_TINT_PALETTE.length]);
        rings.setColorAt(i, tint);
      }
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      rings.count = 0;
    }

    const auroras = auroraMeshRef.current;
    if (auroras) {
      for (let i = 0; i < MAX_LIVING_AURORA_CURTAINS; i += 1) {
        tint.set(AURORA_TINT_PALETTE[i % AURORA_TINT_PALETTE.length]);
        auroras.setColorAt(i, tint);
      }
      if (auroras.instanceColor) auroras.instanceColor.needsUpdate = true;
      auroras.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingStormAuroraResources(
        boltGeo,
        ringGeo,
        auroraGeo,
        boltMat,
        ringMat,
        auroraMat,
      );
    },
    [boltGeo, ringGeo, auroraGeo, boltMat, ringMat, auroraMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    atmosphere: atmosphere ?? null,
    weather: weather ?? null,
    aeolian: aeolian ?? null,
    geothermal: geothermal ?? null,
    snow: snow ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.weather = weather ?? null;
  stepOptionsRef.current.aeolian = aeolian ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingStormAurora(grid, stormAurora, delta, stepOptionsRef.current);
    }

    const bolts = boltMeshRef.current;
    const rings = ringMeshRef.current;
    const auroras = auroraMeshRef.current;
    const flash = flashLightRef.current;

    if (!stormAurora.enabled) {
      if (bolts && bolts.count !== 0) bolts.count = 0;
      if (rings && rings.count !== 0) rings.count = 0;
      if (auroras && auroras.count !== 0) auroras.count = 0;
      if (flash && flash.intensity !== 0) flash.intensity = 0;
      return;
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    if (bolts) {
      bolts.count = writeLivingLightningBoltMatrices(
        stormAurora,
        bolts.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      bolts.instanceMatrix.needsUpdate = true;
    }

    if (rings) {
      rings.count = writeLivingStrikeRingMatrices(
        stormAurora,
        rings.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      rings.instanceMatrix.needsUpdate = true;
    }

    if (auroras) {
      auroras.count = writeLivingAuroraCurtainMatrices(
        grid,
        stormAurora,
        auroras.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      auroras.instanceMatrix.needsUpdate = true;
    }

    if (flash) {
      if (prefersReducedMotion || stormAurora.flashIntensity01 <= 0.02) {
        flash.intensity = 0;
      } else {
        flash.position.set(
          stormAurora.flashWorldX,
          stormAurora.flashWorldY,
          stormAurora.flashWorldZ,
        );
        flash.intensity = stormAurora.flashIntensity01 * 14;
      }
    }
  });

  return (
    <group name="living_storm_aurora_3d">
      <pointLight
        ref={flashLightRef}
        color="#b8ebff"
        intensity={0}
        distance={26}
        decay={1.8}
      />
      <instancedMesh
        ref={boltMeshRef}
        args={[boltGeo, boltMat, MAX_LIVING_LIGHTNING_BOLTS]}
        frustumCulled={false}
        renderOrder={8}
      />
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeo, ringMat, MAX_LIVING_STRIKE_RINGS]}
        frustumCulled={false}
        renderOrder={5}
      />
      <instancedMesh
        ref={auroraMeshRef}
        args={[auroraGeo, auroraMat, MAX_LIVING_AURORA_CURTAINS]}
        frustumCulled={false}
        renderOrder={7}
      />
    </group>
  );
};

export default LivingStormAurora3D;
