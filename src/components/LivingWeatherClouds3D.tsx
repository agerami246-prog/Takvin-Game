import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from '../utils/livingGeothermalVentsEngine';
import type { LivingAeolianWindState } from '../utils/livingAeolianWindEngine';
import {
  disposeLivingWeatherResources,
  LivingWeatherCloudsState,
  MAX_LIVING_RAIN_RIPPLES,
  MAX_LIVING_RAIN_SHAFTS,
  MAX_LIVING_WEATHER_CLOUDS,
  stepLivingWeatherClouds,
  writeLivingRainRippleMatrices,
  writeLivingRainShaftMatrices,
  writeLivingWeatherCloudMatrices,
} from '../utils/livingWeatherCloudsEngine';

export interface LivingWeatherClouds3DProps {
  grid: LivingTerrainGrid;
  weather: LivingWeatherCloudsState;
  flow?: LivingWaterFlowState;
  moisture?: LivingSoilMoistureState;
  atmosphere?: LivingAtmosphereState;
  snow?: LivingSnowAccumulationState;
  geothermal?: LivingGeothermalVentsState;
  aeolian?: LivingAeolianWindState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const CLOUD_TINT_PALETTE = [
  '#f6f8fa',
  '#e7eff5',
  '#fbf4ea',
  '#dce7f0',
  '#f1f5f8',
] as const;

const RAIN_SHAFT_TINT_PALETTE = [
  '#b8e9f5',
  '#d2f2fa',
  '#9bd9ec',
  '#e3f7fc',
] as const;

const RIPPLE_TINT_PALETTE = [
  '#c4f0f9',
  '#def8fd',
  '#9be0f0',
  '#ebfafe',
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

function appendCloudLobe(
  positions: number[],
  colors: number[],
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  topCol: readonly [number, number, number],
  midCol: readonly [number, number, number],
  bellyCol: readonly [number, number, number],
): void {
  const sides = 7;
  const upperY = cy + ry * 0.42;
  const lowerY = cy - ry * 0.34;
  const apexY = cy + ry;
  const baseY = cy - ry * 0.56;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const u0x = cx + Math.cos(a0) * rx * 0.78;
    const u0z = cz + Math.sin(a0) * rz * 0.78;
    const u1x = cx + Math.cos(a1) * rx * 0.78;
    const u1z = cz + Math.sin(a1) * rz * 0.78;

    const m0x = cx + Math.cos(a0) * rx;
    const m0z = cz + Math.sin(a0) * rz;
    const m1x = cx + Math.cos(a1) * rx;
    const m1z = cz + Math.sin(a1) * rz;

    // Sunlit crown cap
    pushColoredTriangle(
      positions, colors,
      u0x, upperY, u0z, topCol[0], topCol[1], topCol[2],
      cx, apexY, cz, topCol[0], topCol[1], topCol[2],
      u1x, upperY, u1z, topCol[0], topCol[1], topCol[2],
    );

    // Mid billowing flank band
    pushColoredTriangle(
      positions, colors,
      m0x, lowerY, m0z, midCol[0], midCol[1], midCol[2],
      u0x, upperY, u0z, topCol[0], topCol[1], topCol[2],
      m1x, lowerY, m1z, midCol[0], midCol[1], midCol[2],
    );
    pushColoredTriangle(
      positions, colors,
      m1x, lowerY, m1z, midCol[0], midCol[1], midCol[2],
      u0x, upperY, u0z, topCol[0], topCol[1], topCol[2],
      u1x, upperY, u1z, topCol[0], topCol[1], topCol[2],
    );

    // Flattened cool rain-belly underside
    pushColoredTriangle(
      positions, colors,
      m1x, lowerY, m1z, midCol[0], midCol[1], midCol[2],
      cx, baseY, cz, bellyCol[0], bellyCol[1], bellyCol[2],
      m0x, lowerY, m0z, midCol[0], midCol[1], midCol[2],
    );
  }
}

/**
 * Builds a composite 5-lobe sculpted low-poly cumulus cloud cluster:
 * (1) Tall central sunlit dome,
 * (2) Twin asymmetric flanking billows,
 * (3) Leading & trailing soft shoulder puffs over a flattened cool rain-charged base.
 */
export function createOrographicCloudClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const sunlitTop: readonly [number, number, number] = [0.98, 0.97, 0.94];
  const brightMid: readonly [number, number, number] = [0.86, 0.9, 0.94];
  const rainBelly: readonly [number, number, number] = [0.54, 0.63, 0.72];

  // Primary central crown
  appendCloudLobe(positions, colors, 0, 0.24, 0, 0.62, 0.56, 0.56, sunlitTop, brightMid, rainBelly);
  // Left & right flanking billows
  appendCloudLobe(positions, colors, -0.56, 0.04, 0.08, 0.48, 0.4, 0.44, sunlitTop, brightMid, rainBelly);
  appendCloudLobe(positions, colors, 0.58, 0.08, -0.06, 0.5, 0.42, 0.46, sunlitTop, brightMid, rainBelly);
  // Front & rear trailing puffs
  appendCloudLobe(positions, colors, 0.14, 0.02, 0.46, 0.44, 0.34, 0.38, sunlitTop, brightMid, rainBelly);
  appendCloudLobe(positions, colors, -0.18, 0.06, -0.44, 0.42, 0.36, 0.38, sunlitTop, brightMid, rainBelly);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function appendRainStreakBlade(
  positions: number[],
  colors: number[],
  offsetX: number,
  offsetZ: number,
  halfWidth: number,
  lengthY: number,
  twistRad: number,
  topCol: readonly [number, number, number],
  midCol: readonly [number, number, number],
  tipCol: readonly [number, number, number],
): void {
  const cos = Math.cos(twistRad);
  const sin = Math.sin(twistRad);
  const dx = cos * halfWidth;
  const dz = sin * halfWidth;

  const topY = lengthY * 0.5;
  const midY = 0;
  const botY = -lengthY * 0.5;

  // Cross-card 1 (front-facing tapered diamond)
  pushColoredTriangle(
    positions, colors,
    offsetX, topY, offsetZ, topCol[0], topCol[1], topCol[2],
    offsetX - dx, midY, offsetZ - dz, midCol[0], midCol[1], midCol[2],
    offsetX + dx, midY, offsetZ + dz, midCol[0], midCol[1], midCol[2],
  );
  pushColoredTriangle(
    positions, colors,
    offsetX - dx, midY, offsetZ - dz, midCol[0], midCol[1], midCol[2],
    offsetX, botY, offsetZ, tipCol[0], tipCol[1], tipCol[2],
    offsetX + dx, midY, offsetZ + dz, midCol[0], midCol[1], midCol[2],
  );

  // Orthogonal cross-card 2 so the streak reads cleanly from every camera angle
  const pdx = -sin * halfWidth;
  const pdz = cos * halfWidth;
  pushColoredTriangle(
    positions, colors,
    offsetX, topY, offsetZ, topCol[0], topCol[1], topCol[2],
    offsetX - pdx, midY, offsetZ - pdz, midCol[0], midCol[1], midCol[2],
    offsetX + pdx, midY, offsetZ + pdz, midCol[0], midCol[1], midCol[2],
  );
  pushColoredTriangle(
    positions, colors,
    offsetX - pdx, midY, offsetZ - pdz, midCol[0], midCol[1], midCol[2],
    offsetX, botY, offsetZ, tipCol[0], tipCol[1], tipCol[2],
    offsetX + pdx, midY, offsetZ + pdz, midCol[0], midCol[1], midCol[2],
  );
}

/**
 * Builds a composite 3-blade bundled precipitation rain-shaft cluster aligned vertically
 * so per-instance matrices can slant streaks along local wind vectors.
 */
export function createRainShaftStreakGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const topCol: readonly [number, number, number] = [0.68, 0.87, 0.95];
  const midCol: readonly [number, number, number] = [0.85, 0.96, 1.0];
  const tipCol: readonly [number, number, number] = [0.58, 0.83, 0.94];

  appendRainStreakBlade(positions, colors, 0, 0, 0.16, 1.85, 0, topCol, midCol, tipCol);
  appendRainStreakBlade(positions, colors, 0.28, 0.14, 0.11, 1.38, 0.65, topCol, midCol, tipCol);
  appendRainStreakBlade(positions, colors, -0.24, -0.18, 0.12, 1.46, 1.25, topCol, midCol, tipCol);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a grounded composite double-ring rain splash ripple & micro-crown halo
 * pivoted flush at y >= 0 for crisp wet-ground impact rings without Z-fighting.
 */
export function createRainSplashRippleGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 10;

  const innerBright: readonly [number, number, number] = [0.92, 0.98, 1.0];
  const outerMist: readonly [number, number, number] = [0.58, 0.86, 0.95];

  const rings: ReadonlyArray<readonly [number, number, number]> = [
    [0.24, 0.42, 0.05],
    [0.64, 0.92, 0.02],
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
        ix0, lipY, iz0, innerBright[0], innerBright[1], innerBright[2],
        ox0, 0.005, oz0, outerMist[0], outerMist[1], outerMist[2],
        ix1, lipY, iz1, innerBright[0], innerBright[1], innerBright[2],
      );
      pushColoredTriangle(
        positions, colors,
        ix1, lipY, iz1, innerBright[0], innerBright[1], innerBright[2],
        ox0, 0.005, oz0, outerMist[0], outerMist[1], outerMist[2],
        ox1, 0.005, oz1, outerMist[0], outerMist[1], outerMist[2],
      );
    }
  }

  // Subtle central splash droplet crown
  const crownSides = 6;
  for (let i = 0; i < crownSides; i += 1) {
    const a0 = (i / crownSides) * Math.PI * 2;
    const a1 = ((i + 1) / crownSides) * Math.PI * 2;
    pushColoredTriangle(
      positions, colors,
      Math.cos(a0) * 0.14, 0.01, Math.sin(a0) * 0.14, outerMist[0], outerMist[1], outerMist[2],
      0, 0.22, 0, innerBright[0], innerBright[1], innerBright[2],
      Math.cos(a1) * 0.14, 0.01, Math.sin(a1) * 0.14, outerMist[0], outerMist[1], outerMist[2],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingWeatherClouds3D: React.FC<LivingWeatherClouds3DProps> = ({
  grid,
  weather,
  flow,
  moisture,
  atmosphere,
  snow,
  geothermal,
  aeolian,
  stepSimulation = false,
  prefersReducedMotion = false,
}) => {
  const cloudMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const rainShaftMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const rippleMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const cloudGeo = useMemo(() => createOrographicCloudClusterGeometry(), []);
  const rainShaftGeo = useMemo(() => createRainShaftStreakGeometry(), []);
  const rippleGeo = useMemo(() => createRainSplashRippleGeometry(), []);

  // Varied PBR roughness/metalness across soft cumulus clouds, glassy rain streaks, and splash ripples
  const cloudMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        transparent: true,
        opacity: 0.9,
        flatShading: true,
      }),
    [],
  );

  const rainShaftMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.28,
        metalness: 0.08,
        transparent: true,
        opacity: 0.46,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        flatShading: true,
        toneMapped: true,
      }),
    [],
  );

  const rippleMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.06,
        transparent: true,
        opacity: 0.42,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        flatShading: true,
        toneMapped: true,
      }),
    [],
  );

  // Seed deterministic per-instance colors once on mount (zero GC in render loop)
  useEffect(() => {
    const tint = new THREE.Color();

    const clouds = cloudMeshRef.current;
    if (clouds) {
      for (let i = 0; i < MAX_LIVING_WEATHER_CLOUDS; i += 1) {
        tint.set(CLOUD_TINT_PALETTE[i % CLOUD_TINT_PALETTE.length]);
        clouds.setColorAt(i, tint);
      }
      if (clouds.instanceColor) clouds.instanceColor.needsUpdate = true;
      clouds.count = 0;
    }

    const shafts = rainShaftMeshRef.current;
    if (shafts) {
      for (let i = 0; i < MAX_LIVING_RAIN_SHAFTS; i += 1) {
        tint.set(RAIN_SHAFT_TINT_PALETTE[i % RAIN_SHAFT_TINT_PALETTE.length]);
        shafts.setColorAt(i, tint);
      }
      if (shafts.instanceColor) shafts.instanceColor.needsUpdate = true;
      shafts.count = 0;
    }

    const ripples = rippleMeshRef.current;
    if (ripples) {
      for (let i = 0; i < MAX_LIVING_RAIN_RIPPLES; i += 1) {
        tint.set(RIPPLE_TINT_PALETTE[i % RIPPLE_TINT_PALETTE.length]);
        ripples.setColorAt(i, tint);
      }
      if (ripples.instanceColor) ripples.instanceColor.needsUpdate = true;
      ripples.count = 0;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingWeatherResources(
        cloudGeo,
        rainShaftGeo,
        rippleGeo,
        cloudMat,
        rainShaftMat,
        rippleMat,
      );
    },
    [cloudGeo, rainShaftGeo, rippleGeo, cloudMat, rainShaftMat, rippleMat],
  );

  // Reusable step options ref (zero per-frame heap allocations)
  const stepOptionsRef = useRef({
    flow: flow ?? null,
    moisture: moisture ?? null,
    atmosphere: atmosphere ?? null,
    snow: snow ?? null,
    geothermal: geothermal ?? null,
    aeolian: aeolian ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.flow = flow ?? null;
  stepOptionsRef.current.moisture = moisture ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.snow = snow ?? null;
  stepOptionsRef.current.geothermal = geothermal ?? null;
  stepOptionsRef.current.aeolian = aeolian ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingWeatherClouds(grid, weather, delta, stepOptionsRef.current);
    }

    const clouds = cloudMeshRef.current;
    const shafts = rainShaftMeshRef.current;
    const ripples = rippleMeshRef.current;

    if (!weather.enabled) {
      if (clouds && clouds.count !== 0) clouds.count = 0;
      if (shafts && shafts.count !== 0) shafts.count = 0;
      if (ripples && ripples.count !== 0) ripples.count = 0;
      return;
    }

    const writeOptions = prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined;

    if (clouds) {
      clouds.count = writeLivingWeatherCloudMatrices(
        grid,
        weather,
        clouds.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      clouds.instanceMatrix.needsUpdate = true;
    }

    if (shafts) {
      shafts.count = writeLivingRainShaftMatrices(
        weather,
        shafts.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      shafts.instanceMatrix.needsUpdate = true;
    }

    if (ripples) {
      ripples.count = writeLivingRainRippleMatrices(
        weather,
        ripples.instanceMatrix.array as Float32Array,
        writeOptions,
      );
      ripples.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="living_weather_clouds_3d">
      <instancedMesh
        ref={cloudMeshRef}
        args={[cloudGeo, cloudMat, MAX_LIVING_WEATHER_CLOUDS]}
        frustumCulled={false}
        castShadow
        renderOrder={6}
      />
      <instancedMesh
        ref={rainShaftMeshRef}
        args={[rainShaftGeo, rainShaftMat, MAX_LIVING_RAIN_SHAFTS]}
        frustumCulled={false}
        renderOrder={5}
      />
      <instancedMesh
        ref={rippleMeshRef}
        args={[rippleGeo, rippleMat, MAX_LIVING_RAIN_RIPPLES]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
};

export default LivingWeatherClouds3D;
