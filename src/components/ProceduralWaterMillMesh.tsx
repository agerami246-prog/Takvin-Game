import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  WATER_MILL_3D_WHEEL_CONFIG,
  resolveWaterWheelAngularStep,
} from '../utils/waterMillVisualConfig';

export interface ProceduralWaterMillMeshProps {
  isHighlighted: boolean;
  prefersReducedMotion: boolean;
  nightIntensity?: number;
  thermalPresetId?: ThermalPresetId;
}

interface BladePlacement {
  readonly y: number;
  readonly z: number;
  readonly rotX: number;
}

const TWO_PI = Math.PI * 2;

// Pre-computed static blade placements around the YZ wheel perimeter (zero per-render/per-frame allocations)
const WHEEL_BLADE_PLACEMENTS: readonly BladePlacement[] = Object.freeze(
  Array.from({ length: WATER_MILL_3D_WHEEL_CONFIG.bladeCount }, (_, idx) => {
    const angle = (idx / WATER_MILL_3D_WHEEL_CONFIG.bladeCount) * TWO_PI;
    const r = WATER_MILL_3D_WHEEL_CONFIG.wheelRadius;
    return Object.freeze({
      y: Math.sin(angle) * r,
      z: Math.cos(angle) * r,
      rotX: -angle,
    });
  }),
);

/**
 * Lightweight Low-Poly 3D Water Mill (`آسیاب آب`) Mesh for built city plots.
 *
 * Features:
 * - Grounded stone foundation pad + stone/brick tower base + pitched terracotta roof + timber eaves
 * - Side wooden waterwheel with axle, dual rims, cross-spokes, and 8 radial paddle blades
 * - Subtle turquoise water trough, flume chute, and animated splash crest
 * - Zero per-frame allocations inside `useFrame` (respects `framePacerEngine` & `ThermalPresetId`)
 * - Strict disposal of all created geometries and materials on unmount (zero WebGL leaks)
 */
export const ProceduralWaterMillMesh: React.FC<ProceduralWaterMillMeshProps> = ({
  isHighlighted,
  prefersReducedMotion,
  nightIntensity = 0,
  thermalPresetId = 'balanced',
}) => {
  const wheelGroupRef = useRef<THREE.Group | null>(null);
  const splashMeshRef = useRef<THREE.Mesh | null>(null);
  const wheelAngleRef = useRef<number>(0);
  const splashPhaseRef = useRef<number>(0);

  const resources = useMemo(() => {
    const { palette, wheelRadius, wheelWidth } = WATER_MILL_3D_WHEEL_CONFIG;

    // Geometries (all low-poly segment counts, bottom-center grounded layout)
    const highlightRingGeo = new THREE.RingGeometry(0.66, 0.76, 24);
    const foundationGeo = new THREE.BoxGeometry(1.06, 0.1, 0.94);
    const towerBaseGeo = new THREE.BoxGeometry(0.54, 0.56, 0.58);
    const timberBandGeo = new THREE.BoxGeometry(0.58, 0.055, 0.62);
    const roofGeo = new THREE.ConeGeometry(0.47, 0.34, 4);
    const chimneyGeo = new THREE.BoxGeometry(0.09, 0.16, 0.09);
    const doorGeo = new THREE.BoxGeometry(0.15, 0.24, 0.03);
    const windowGeo = new THREE.BoxGeometry(0.12, 0.12, 0.025);

    // Waterwheel geometries
    const axleGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.22, 8);
    const wheelRimGeo = new THREE.TorusGeometry(wheelRadius, 0.022, 6, 12);
    const wheelSpokeGeo = new THREE.BoxGeometry(0.028, wheelRadius * 1.92, 0.028);
    const wheelBladeGeo = new THREE.BoxGeometry(wheelWidth, 0.022, 0.072);

    // Water trough, flume, and splash geometries
    const troughBaseGeo = new THREE.BoxGeometry(0.3, 0.12, 0.78);
    const waterSurfaceGeo = new THREE.BoxGeometry(0.22, 0.055, 0.72);
    const flumeGeo = new THREE.BoxGeometry(0.16, 0.045, 0.14);
    const splashGeo = new THREE.BoxGeometry(0.16, 0.026, 0.24);

    // Materials (varied roughness >= 0.25 between masonry, wood, roof, and water)
    const highlightRingMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const foundationMat = new THREE.MeshStandardMaterial({
      color: palette.foundationStoneHex,
      roughness: 0.92,
      metalness: 0.06,
    });
    const towerBrickMat = new THREE.MeshStandardMaterial({
      color: palette.towerBrickHex,
      roughness: 0.86,
      metalness: 0.05,
    });
    const timberTrimMat = new THREE.MeshStandardMaterial({
      color: palette.timberTrimHex,
      roughness: 0.78,
      metalness: 0.06,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: palette.roofTerracottaHex,
      roughness: 0.56,
      metalness: 0.16,
    });
    const wheelWoodMat = new THREE.MeshStandardMaterial({
      color: palette.wheelWoodHex,
      roughness: 0.74,
      metalness: 0.06,
    });
    const bladeWoodMat = new THREE.MeshStandardMaterial({
      color: palette.bladeWoodHex,
      roughness: 0.68,
      metalness: 0.05,
    });
    const axleIronMat = new THREE.MeshStandardMaterial({
      color: palette.axleIronHex,
      roughness: 0.48,
      metalness: 0.42,
    });
    const troughStoneMat = new THREE.MeshStandardMaterial({
      color: palette.troughStoneHex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: palette.waterTurquoiseHex,
      emissive: palette.waterEmissiveHex,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.14,
      transparent: true,
      opacity: 0.88,
    });
    const splashMat = new THREE.MeshStandardMaterial({
      color: palette.splashFoamHex,
      emissive: palette.splashFoamHex,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: palette.windowGlowHex,
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.08,
    });

    const geometries: THREE.BufferGeometry[] = [
      highlightRingGeo,
      foundationGeo,
      towerBaseGeo,
      timberBandGeo,
      roofGeo,
      chimneyGeo,
      doorGeo,
      windowGeo,
      axleGeo,
      wheelRimGeo,
      wheelSpokeGeo,
      wheelBladeGeo,
      troughBaseGeo,
      waterSurfaceGeo,
      flumeGeo,
      splashGeo,
    ];

    const materials: THREE.Material[] = [
      highlightRingMat,
      foundationMat,
      towerBrickMat,
      timberTrimMat,
      roofMat,
      wheelWoodMat,
      bladeWoodMat,
      axleIronMat,
      troughStoneMat,
      waterMat,
      splashMat,
      windowMat,
    ];

    return {
      highlightRingGeo,
      foundationGeo,
      towerBaseGeo,
      timberBandGeo,
      roofGeo,
      chimneyGeo,
      doorGeo,
      windowGeo,
      axleGeo,
      wheelRimGeo,
      wheelSpokeGeo,
      wheelBladeGeo,
      troughBaseGeo,
      waterSurfaceGeo,
      flumeGeo,
      splashGeo,
      highlightRingMat,
      foundationMat,
      towerBrickMat,
      timberTrimMat,
      roofMat,
      wheelWoodMat,
      bladeWoodMat,
      axleIronMat,
      troughStoneMat,
      waterMat,
      splashMat,
      windowMat,
      geometries,
      materials,
    };
  }, []);

  // Update warm window emissive cleanly without recreating materials
  useEffect(() => {
    const safeNight = Number.isFinite(nightIntensity) ? Math.min(1, Math.max(0, nightIntensity)) : 0;
    resources.windowMat.emissiveIntensity = 0.35 + safeNight * 1.15;
  }, [nightIntensity, resources]);

  // Dispose every allocated WebGL geometry and material on unmount (zero leaks)
  useEffect(() => {
    return () => {
      for (let i = 0; i < resources.geometries.length; i += 1) {
        resources.geometries[i].dispose();
      }
      for (let i = 0; i < resources.materials.length; i += 1) {
        resources.materials[i].dispose();
      }
    };
  }, [resources]);

  // Zero-allocation animation loop paced by Planet3D's framePacerEngine & ThermalPresetId
  useFrame((_, delta) => {
    const step = resolveWaterWheelAngularStep(delta, thermalPresetId, prefersReducedMotion);
    if (step === 0) return;

    const wheelGroup = wheelGroupRef.current;
    if (wheelGroup) {
      let nextAngle = wheelAngleRef.current + step;
      if (nextAngle >= TWO_PI) {
        nextAngle -= TWO_PI;
      }
      wheelAngleRef.current = nextAngle;
      wheelGroup.rotation.x = nextAngle;
    }

    const splashMesh = splashMeshRef.current;
    if (splashMesh && thermalPresetId !== 'ultra_cool') {
      const nextPhase =
        splashPhaseRef.current + step * (WATER_MILL_3D_WHEEL_CONFIG.splashPulseFrequency / 1.45);
      splashPhaseRef.current = nextPhase >= TWO_PI ? nextPhase - TWO_PI : nextPhase;
      const pulse =
        1 + Math.sin(splashPhaseRef.current) * WATER_MILL_3D_WHEEL_CONFIG.splashPulseAmplitude;
      splashMesh.scale.set(pulse, 1, pulse);
    }
  });

  return (
    <group name="procedural_water_mill">
      {isHighlighted && (
        <mesh
          geometry={resources.highlightRingGeo}
          material={resources.highlightRingMat}
          position={[0, 0.025, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      )}

      {/* Grounded stone foundation pad */}
      <mesh
        geometry={resources.foundationGeo}
        material={resources.foundationMat}
        position={[0, 0.05, 0]}
        castShadow
        receiveShadow
      />

      {/* Stone/brick mill tower + pitched roof */}
      <group position={[-0.15, 0.1, -0.02]}>
        <mesh
          geometry={resources.towerBaseGeo}
          material={resources.towerBrickMat}
          position={[0, 0.28, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.timberBandGeo}
          material={resources.timberTrimMat}
          position={[0, 0.56, 0]}
          castShadow
        />
        <mesh
          geometry={resources.roofGeo}
          material={resources.roofMat}
          position={[0, 0.75, 0]}
          rotation={[0, Math.PI / 4, 0]}
          castShadow
        />
        <mesh
          geometry={resources.chimneyGeo}
          material={resources.foundationMat}
          position={[-0.14, 0.74, -0.12]}
          castShadow
        />
        {/* Wooden door + warm glowing mill window on front face */}
        <mesh
          geometry={resources.doorGeo}
          material={resources.timberTrimMat}
          position={[0, 0.12, 0.295]}
        />
        <mesh
          geometry={resources.windowGeo}
          material={resources.windowMat}
          position={[0, 0.39, 0.296]}
        />
      </group>

      {/* Elevated wooden flume chute feeding water onto the wheel */}
      <mesh
        geometry={resources.flumeGeo}
        material={resources.timberTrimMat}
        position={[0.17, 0.53, -0.18]}
        castShadow
      />

      {/* Side wooden waterwheel rotating smoothly around its X axle */}
      <group ref={wheelGroupRef} position={[0.24, 0.35, -0.02]} name="water_mill_wheel">
        <mesh
          geometry={resources.axleGeo}
          material={resources.axleIronMat}
          position={[-0.04, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        />
        {/* Dual wooden outer rims */}
        <mesh
          geometry={resources.wheelRimGeo}
          material={resources.wheelWoodMat}
          position={[-0.038, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
        />
        <mesh
          geometry={resources.wheelRimGeo}
          material={resources.wheelWoodMat}
          position={[0.038, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
        />
        {/* Cross spokes */}
        <mesh
          geometry={resources.wheelSpokeGeo}
          material={resources.wheelWoodMat}
          position={[0, 0, 0]}
        />
        <mesh
          geometry={resources.wheelSpokeGeo}
          material={resources.wheelWoodMat}
          position={[0, 0, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* 8 radial wooden paddle blades */}
        {WHEEL_BLADE_PLACEMENTS.map((blade, index) => (
          <mesh
            key={index}
            geometry={resources.wheelBladeGeo}
            material={resources.bladeWoodMat}
            position={[0, blade.y, blade.z]}
            rotation={[blade.rotX, 0, 0]}
            castShadow
          />
        ))}
      </group>

      {/* Subtle turquoise water trough & animated splash base */}
      <group position={[0.27, 0.1, -0.02]}>
        <mesh
          geometry={resources.troughBaseGeo}
          material={resources.troughStoneMat}
          position={[0, 0.04, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.waterSurfaceGeo}
          material={resources.waterMat}
          position={[0, 0.095, 0]}
          receiveShadow
        />
        <mesh
          ref={splashMeshRef}
          geometry={resources.splashGeo}
          material={resources.splashMat}
          position={[-0.02, 0.132, 0.04]}
        />
      </group>
    </group>
  );
};

export default ProceduralWaterMillMesh;
