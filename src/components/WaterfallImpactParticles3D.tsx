import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import {
  disposeWaterfallImpactResources,
  FOAM_PARTICLES_PER_WATERFALL,
  MAX_WATERFALL_IMPACTS,
  MIST_PARTICLES_PER_WATERFALL,
  SPLASH_RINGS_PER_WATERFALL,
  writeCascadePlungeFoamMatrices,
  writeCascadePlungeMistMatrices,
  writeCascadeSplashRingMatrices,
} from '../utils/waterfallImpactParticlesEngine';
import { createWaterfallSplashRingTexture } from '../utils/waterfallRibbonEngine';

export interface WaterfallImpactParticles3DProps {
  grid: LivingTerrainGrid;
  flow: LivingWaterFlowState;
  atmosphere?: LivingAtmosphereState;
  maxSpouts?: number;
  minSpoutSpacingCells?: number;
  prefersReducedMotion?: boolean;
}

const FOAM_DAY_COLOR = new THREE.Color('#cceef4');
const FOAM_SUNSET_COLOR = new THREE.Color('#e6dfd0');
const FOAM_NIGHT_COLOR = new THREE.Color('#b6d8ee');

const MIST_DAY_COLOR = new THREE.Color('#a6dae4');
const MIST_SUNSET_COLOR = new THREE.Color('#c2d0cf');
const MIST_NIGHT_COLOR = new THREE.Color('#7aaec8');

const RING_DAY_COLOR = new THREE.Color('#daf5f8');
const RING_SUNSET_COLOR = new THREE.Color('#ebE3d4');
const RING_NIGHT_COLOR = new THREE.Color('#bedcf0');

export const WaterfallImpactParticles3D: React.FC<WaterfallImpactParticles3DProps> = ({
  grid,
  flow,
  atmosphere,
  maxSpouts,
  minSpoutSpacingCells = 2,
  prefersReducedMotion = false,
}) => {
  const foamMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const mistMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ringMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevRingCountRef = useRef(0);
  const prevFoamCountRef = useRef(0);
  const prevMistCountRef = useRef(0);

  const foamGeometry = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []);
  const foamMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#e6dfd0',
    roughness: 0.45,
    metalness: 0.02,
    transparent: true,
    opacity: 0.28,
    blending: THREE.NormalBlending,
    depthWrite: false,
    toneMapped: true,
  }), []);

  const mistGeometry = useMemo(() => new THREE.SphereGeometry(1, 7, 5), []);
  const mistMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#c2d0cf',
    roughness: 0.7,
    metalness: 0,
    transparent: true,
    opacity: 0.12,
    blending: THREE.NormalBlending,
    depthWrite: false,
    toneMapped: true,
  }), []);

  const ringTexture = useMemo(() => createWaterfallSplashRingTexture(128), []);
  const ringGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);
  const ringMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ebe3d4',
    map: ringTexture,
    roughness: 0.38,
    metalness: 0.02,
    transparent: true,
    opacity: 0.52,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    toneMapped: true,
  }), [ringTexture]);

  const writeOptionsRef = useRef<{
    maxSpouts?: number;
    minSpoutSpacingCells?: number;
  }>({
    maxSpouts,
    minSpoutSpacingCells,
  });
  writeOptionsRef.current.maxSpouts = maxSpouts;
  writeOptionsRef.current.minSpoutSpacingCells = minSpoutSpacingCells;

  useEffect(() => () => {
    disposeWaterfallImpactResources(
      foamGeometry,
      foamMaterial,
      mistGeometry,
      mistMaterial,
      ringGeometry,
      ringMaterial,
      ringTexture,
    );
  }, [foamGeometry, foamMaterial, mistGeometry, mistMaterial, ringGeometry, ringMaterial, ringTexture]);

  useFrame(({ clock }) => {
    const elapsedTime = prefersReducedMotion ? 0 : clock.elapsedTime;
    const opts = maxSpouts !== undefined ? writeOptionsRef.current : undefined;

    const ringMesh = ringMeshRef.current;
    if (ringMesh) {
      const nextRingCount = writeCascadeSplashRingMatrices(
        grid,
        flow,
        ringMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        opts,
      );
      ringMesh.count = nextRingCount;
      if (nextRingCount > 0 || prevRingCountRef.current > 0) {
        ringMesh.instanceMatrix.needsUpdate = true;
        prevRingCountRef.current = nextRingCount;
      }
    }

    const foamMesh = foamMeshRef.current;
    if (foamMesh) {
      const nextFoamCount = writeCascadePlungeFoamMatrices(
        grid,
        flow,
        foamMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        opts,
      );
      foamMesh.count = nextFoamCount;
      if (nextFoamCount > 0 || prevFoamCountRef.current > 0) {
        foamMesh.instanceMatrix.needsUpdate = true;
        prevFoamCountRef.current = nextFoamCount;
      }
    }

    const mistMesh = mistMeshRef.current;
    if (mistMesh) {
      const nextMistCount = writeCascadePlungeMistMatrices(
        grid,
        flow,
        mistMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        opts,
      );
      mistMesh.count = nextMistCount;
      if (nextMistCount > 0 || prevMistCountRef.current > 0) {
        mistMesh.instanceMatrix.needsUpdate = true;
        prevMistCountRef.current = nextMistCount;
      }
    }

    if (atmosphere) {
      const isNight = atmosphere.targetPreset === 'snowy_night';
      const isSunset = atmosphere.targetPreset === 'amber_sunset';
      foamMaterial.color.lerp(
        isNight ? FOAM_NIGHT_COLOR : isSunset ? FOAM_SUNSET_COLOR : FOAM_DAY_COLOR,
        0.08,
      );
      mistMaterial.color.lerp(
        isNight ? MIST_NIGHT_COLOR : isSunset ? MIST_SUNSET_COLOR : MIST_DAY_COLOR,
        0.08,
      );
      ringMaterial.color.lerp(
        isNight ? RING_NIGHT_COLOR : isSunset ? RING_SUNSET_COLOR : RING_DAY_COLOR,
        0.08,
      );
    }
  });

  return (
    <group>
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeometry, ringMaterial, MAX_WATERFALL_IMPACTS * SPLASH_RINGS_PER_WATERFALL]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={foamMeshRef}
        args={[foamGeometry, foamMaterial, MAX_WATERFALL_IMPACTS * FOAM_PARTICLES_PER_WATERFALL]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={mistMeshRef}
        args={[mistGeometry, mistMaterial, MAX_WATERFALL_IMPACTS * MIST_PARTICLES_PER_WATERFALL]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={5}
      />
    </group>
  );
};

export default WaterfallImpactParticles3D;