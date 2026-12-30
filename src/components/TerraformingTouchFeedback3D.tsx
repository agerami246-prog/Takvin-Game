import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  writeTouchRippleMatrices,
  writeTouchSparkleMatrices,
  type TouchFeedbackPool,
  MAX_TOUCH_RIPPLE_SLOTS,
  SPARKLES_PER_TOUCH,
} from '../utils/gameFeelEngine';

export interface TerraformingTouchFeedback3DProps {
  pool: TouchFeedbackPool;
  prefersReducedMotion?: boolean;
}

export const TerraformingTouchFeedback3D: React.FC<TerraformingTouchFeedback3DProps> = ({
  pool,
  prefersReducedMotion = false,
}) => {
  const rippleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const sparkleMeshRef = useRef<THREE.InstancedMesh | null>(null);

  // Reusable ring geometry for expanding ripple
  const rippleGeometry = useMemo(() => {
    const geo = new THREE.RingGeometry(0.72, 1.0, 32);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const rippleMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#7adfd5',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  // Low-poly sparkle octahedron
  const sparkleGeometry = useMemo(() => new THREE.OctahedronGeometry(1.0, 0), []);
  const sparkleMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffd166',
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        toneMapped: true,
      }),
    [],
  );

  useEffect(() => () => {
    rippleGeometry.dispose();
    rippleMaterial.dispose();
    sparkleGeometry.dispose();
    sparkleMaterial.dispose();
  }, [rippleGeometry, rippleMaterial, sparkleGeometry, sparkleMaterial]);

  useFrame(({ clock }) => {
    const currentTimeSec = clock.elapsedTime;

    const rippleMesh = rippleMeshRef.current;
    if (rippleMesh) {
      const activeRipples = writeTouchRippleMatrices(
        pool,
        rippleMesh.instanceMatrix.array as Float32Array,
        currentTimeSec,
        prefersReducedMotion,
      );
      rippleMesh.count = activeRipples;
      if (activeRipples > 0) {
        rippleMesh.instanceMatrix.needsUpdate = true;
      }
    }

    const sparkleMesh = sparkleMeshRef.current;
    if (sparkleMesh) {
      const activeSparkles = writeTouchSparkleMatrices(
        pool,
        sparkleMesh.instanceMatrix.array as Float32Array,
        currentTimeSec,
        prefersReducedMotion,
      );
      sparkleMesh.count = activeSparkles;
      if (activeSparkles > 0) {
        sparkleMesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group renderOrder={6}>
      <instancedMesh
        ref={rippleMeshRef}
        args={[rippleGeometry, rippleMaterial, MAX_TOUCH_RIPPLE_SLOTS]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
      />
      <instancedMesh
        ref={sparkleMeshRef}
        args={[sparkleGeometry, sparkleMaterial, MAX_TOUCH_RIPPLE_SLOTS * SPARKLES_PER_TOUCH]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
};

export default TerraformingTouchFeedback3D;
