import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createLivingInstancedSnowState,
  disposeLivingInstancedSnowResources,
  disposeLivingInstancedSnowState,
  LivingInstancedSnowState,
  MAX_INSTANCED_SNOW_FLAKES,
  stepLivingInstancedSnow,
  writeLivingInstancedSnowMatrices,
} from '../utils/livingInstancedSnowEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';

export interface LivingInstancedSnow3DProps {
  state?: LivingInstancedSnowState;
  atmosphere?: LivingAtmosphereState;
  enabled?: boolean;
  prefersReducedMotion?: boolean;
  count?: number;
}

const SNOW_DAY_COLOR = new THREE.Color('#f0f9ff');
const SNOW_SUNSET_COLOR = new THREE.Color('#faedcd');
const SNOW_NIGHT_COLOR = new THREE.Color('#e0f2fe');
const REDUCED_MOTION_OPTIONS = Object.freeze({ prefersReducedMotion: true });
const NORMAL_MOTION_OPTIONS = Object.freeze({ prefersReducedMotion: false });

export const LivingInstancedSnow3D: React.FC<LivingInstancedSnow3DProps> = ({
  state: externalState,
  atmosphere,
  enabled = true,
  prefersReducedMotion = false,
  count = MAX_INSTANCED_SNOW_FLAKES,
}) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevCountRef = useRef(0);

  const internalState = useMemo(() => createLivingInstancedSnowState(count), [count]);
  const snowState = externalState ?? internalState;

  const geometry = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f0f9ff',
        roughness: 0.35,
        metalness: 0.05,
        emissive: new THREE.Color('#bae6fd'),
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      disposeLivingInstancedSnowResources(geometry, material);
      if (!externalState) {
        disposeLivingInstancedSnowState(internalState);
      }
    },
    [geometry, material, externalState, internalState],
  );

  useFrame(({ clock }, delta) => {
    const mesh = meshRef.current;
    if (!enabled) {
      if (mesh && prevCountRef.current > 0) {
        mesh.count = 0;
        mesh.instanceMatrix.needsUpdate = true;
        prevCountRef.current = 0;
      }
      return;
    }

    const motionOptions = prefersReducedMotion ? REDUCED_MOTION_OPTIONS : NORMAL_MOTION_OPTIONS;
    const elapsedTime = clock.elapsedTime;
    stepLivingInstancedSnow(snowState, delta, motionOptions);

    if (mesh) {
      const nextCount = writeLivingInstancedSnowMatrices(
        snowState,
        mesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        motionOptions,
      );
      mesh.count = nextCount;
      if (nextCount > 0 || prevCountRef.current > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        prevCountRef.current = nextCount;
      }
    }

    if (atmosphere) {
      const isNight = atmosphere.targetPreset === 'snowy_night';
      const isSunset = atmosphere.targetPreset === 'amber_sunset';
      material.color.lerp(
        isNight ? SNOW_NIGHT_COLOR : isSunset ? SNOW_SUNSET_COLOR : SNOW_DAY_COLOR,
        0.08,
      );
    }
  });

  return (
    <group name="living_instanced_snow_3d" visible={enabled}>
      <instancedMesh
        ref={meshRef}
        args={[geometry, material, snowState.flakeCount]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={6}
      />
    </group>
  );
};

export default LivingInstancedSnow3D;
