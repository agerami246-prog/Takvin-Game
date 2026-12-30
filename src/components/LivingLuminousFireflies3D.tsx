import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingSpringPlacementState } from '../utils/livingSpringPlacementEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingDayNightPaletteState } from '../utils/livingDayNightPaletteEngine';
import {
  disposeLivingLuminousFirefliesResources,
  type LivingLuminousFirefliesState,
  MAX_OBELISK_MOTES,
  MAX_SPRING_FIREFLIES,
  stepLivingLuminousFireflies,
  writeObeliskMoteColors,
  writeObeliskMoteMatrices,
  writeSpringFireflyColors,
  writeSpringFireflyMatrices,
} from '../utils/livingLuminousFirefliesEngine';

export interface LivingLuminousFireflies3DProps {
  grid: LivingTerrainGrid;
  fireflies: LivingLuminousFirefliesState;
  springs?: LivingSpringPlacementState;
  dayNight?: LivingDayNightPaletteState;
  atmosphere?: LivingAtmosphereState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
}

/**
 * Creates low-poly stepped pedestal geometry for the ancient central obelisk.
 */
export function createObeliskPedestalGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  function pushBox(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    cr: number,
    cg: number,
    cb: number,
  ) {
    // 6 faces
    const faces = [
      // Top
      [minX, maxY, maxZ, maxX, maxY, maxZ, maxX, maxY, minZ, minX, maxY, minZ],
      // Front
      [minX, minY, maxZ, maxX, minY, maxZ, maxX, maxY, maxZ, minX, maxY, maxZ],
      // Back
      [maxX, minY, minZ, minX, minY, minZ, minX, maxY, minZ, maxX, maxY, minZ],
      // Left
      [minX, minY, minZ, minX, minY, maxZ, minX, maxY, maxZ, minX, maxY, minZ],
      // Right
      [maxX, minY, maxZ, maxX, minY, minZ, maxX, maxY, minZ, maxX, maxY, maxZ],
      // Bottom
      [minX, minY, minZ, maxX, minY, minZ, maxX, minY, maxZ, minX, minY, maxZ],
    ];

    for (const f of faces) {
      // Triangle 1
      positions.push(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8]);
      colors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
      // Triangle 2
      positions.push(f[0], f[1], f[2], f[6], f[7], f[8], f[9], f[10], f[11]);
      colors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
    }
  }

  // Base step
  pushBox(-0.65, 0.65, 0, 0.16, -0.65, 0.65, 0.22, 0.25, 0.28);
  // Middle plinth step
  pushBox(-0.52, 0.52, 0.16, 0.34, -0.52, 0.52, 0.28, 0.32, 0.35);
  // Upper molded collar
  pushBox(-0.42, 0.42, 0.34, 0.48, -0.42, 0.42, 0.35, 0.38, 0.42);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates low-poly tapered 4-sided carved stone shaft with turquoise rune inscriptions.
 */
export function createObeliskShaftGeometry(height = 3.2): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const bY = 0.48;
  const tY = bY + height;
  const bW = 0.36; // half-width at base
  const tW = 0.20; // half-width at top

  // 4 tapered sides
  const sides = [
    // Front (+Z)
    [-bW, bY, bW, bW, bY, bW, tW, tY, tW, -tW, tY, tW],
    // Right (+X)
    [bW, bY, bW, bW, bY, -bW, tW, tY, -tW, tW, tY, tW],
    // Back (-Z)
    [bW, bY, -bW, -bW, bY, -bW, -tW, tY, -tW, tW, tY, -tW],
    // Left (-X)
    [-bW, bY, -bW, -bW, bY, bW, -tW, tY, tW, -tW, tY, -tW],
  ];

  for (let sIdx = 0; sIdx < sides.length; sIdx += 1) {
    const f = sides[sIdx];
    // Stone tint with subtle variation
    const cr = 0.24 + (sIdx % 2) * 0.04;
    const cg = 0.28 + (sIdx % 2) * 0.04;
    const cb = 0.32 + (sIdx % 2) * 0.05;

    positions.push(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8]);
    colors.push(cr, cg, cb, cr, cg, cb, cr + 0.04, cg + 0.05, cb + 0.06);

    positions.push(f[0], f[1], f[2], f[6], f[7], f[8], f[9], f[10], f[11]);
    colors.push(cr, cg, cb, cr + 0.04, cg + 0.05, cb + 0.06, cr + 0.04, cg + 0.05, cb + 0.06);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates low-poly golden pyramidion apex capstone.
 */
export function createObeliskPyramidionGeometry(baseY = 3.68, capHeight = 0.48, halfW = 0.20): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const apexY = baseY + capHeight;
  const corners = [
    [-halfW, baseY, halfW],
    [halfW, baseY, halfW],
    [halfW, baseY, -halfW],
    [-halfW, baseY, -halfW],
  ];

  for (let i = 0; i < 4; i += 1) {
    const next = (i + 1) % 4;
    const p1 = corners[i];
    const p2 = corners[next];

    positions.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], 0, apexY, 0);

    // Warm radiant gold vertex colors
    const gr = 0.98;
    const gg = 0.78 + (i % 2) * 0.06;
    const gb = 0.16;
    colors.push(gr, gg, gb, gr, gg, gb, 1.0, 0.94, 0.45);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates floating levitating crystal diamond prism above the obelisk spire.
 */
export function createObeliskCrystalGeometry(): THREE.BufferGeometry {
  const geo = new THREE.OctahedronGeometry(0.24, 0);
  geo.scale(0.85, 1.45, 0.85);
  return geo;
}

/**
 * Creates low-poly faceted golden mote particle geometry.
 */
export function createObeliskMoteGeometry(): THREE.BufferGeometry {
  return new THREE.OctahedronGeometry(0.065, 0);
}

/**
 * Creates low-poly bio-luminescent turquoise firefly orb geometry.
 */
export function createSpringFireflyGeometry(): THREE.BufferGeometry {
  return new THREE.IcosahedronGeometry(0.055, 0);
}

export const LivingLuminousFireflies3D: React.FC<LivingLuminousFireflies3DProps> = ({
  grid,
  fireflies,
  springs,
  dayNight,
  atmosphere,
  stepSimulation = true,
  prefersReducedMotion = false,
}) => {
  // Mesh refs
  const obeliskPedestalMeshRef = useRef<THREE.Mesh | null>(null);
  const obeliskShaftMeshRef = useRef<THREE.Mesh | null>(null);
  const obeliskPyramidionMeshRef = useRef<THREE.Mesh | null>(null);
  const obeliskCrystalMeshRef = useRef<THREE.Mesh | null>(null);
  const obeliskLightRef = useRef<THREE.PointLight | null>(null);

  const obeliskMotesInstancedRef = useRef<THREE.InstancedMesh | null>(null);
  const springFirefliesInstancedRef = useRef<THREE.InstancedMesh | null>(null);

  // Stable Geometries
  const pedestalGeo = useMemo(() => createObeliskPedestalGeometry(), []);
  const shaftGeo = useMemo(() => createObeliskShaftGeometry(fireflies.obeliskHeight - 0.9), [fireflies.obeliskHeight]);
  const pyramidionGeo = useMemo(
    () => createObeliskPyramidionGeometry(fireflies.obeliskHeight - 0.42, 0.46, 0.20),
    [fireflies.obeliskHeight],
  );
  const crystalGeo = useMemo(() => createObeliskCrystalGeometry(), []);
  const moteGeo = useMemo(() => createObeliskMoteGeometry(), []);
  const fireflyGeo = useMemo(() => createSpringFireflyGeometry(), []);

  // Stable Materials
  const stoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.82,
        metalness: 0.08,
        flatShading: true,
      }),
    [],
  );

  const goldMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.32,
        metalness: 0.78,
        flatShading: true,
      }),
    [],
  );

  const crystalMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#eab308',
        emissiveIntensity: 0.92,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.92,
        flatShading: true,
      }),
    [],
  );

  const moteMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  const fireflyMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  // Cleanup on unmount
  useEffect(() => () => {
    disposeLivingLuminousFirefliesResources([
      pedestalGeo,
      shaftGeo,
      pyramidionGeo,
      crystalGeo,
      moteGeo,
      fireflyGeo,
      stoneMat,
      goldMat,
      crystalMat,
      moteMat,
      fireflyMat,
    ]);
  }, [
    pedestalGeo,
    shaftGeo,
    pyramidionGeo,
    crystalGeo,
    moteGeo,
    fireflyGeo,
    stoneMat,
    goldMat,
    crystalMat,
    moteMat,
    fireflyMat,
  ]);

  // Reusable step options object (zero allocation in useFrame)
  const stepOptionsRef = useRef({
    dayNight: dayNight ?? null,
    atmosphere: atmosphere ?? null,
    springs: springs ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.dayNight = dayNight ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.springs = springs ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const transformOptionsRef = useRef({
    prefersReducedMotion,
    scaleMultiplier: 1.0,
  });
  transformOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  // Frame Loop (Zero memory allocation)
  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingLuminousFireflies(grid, fireflies, delta, stepOptionsRef.current);
    }

    const crystal = obeliskCrystalMeshRef.current;
    if (crystal) {
      const t = fireflies.timeSeconds;
      const crystalBob = prefersReducedMotion ? 0 : Math.sin(t * 1.6) * 0.08;
      crystal.position.y = fireflies.obeliskHeight + 0.35 + crystalBob;
      if (!prefersReducedMotion) {
        crystal.rotation.y = t * 0.9;
      }
    }

    const light = obeliskLightRef.current;
    if (light) {
      const nightBoost = fireflies.ambientNightBoost01;
      const surge = fireflies.pulseSurge01;
      light.position.y = fireflies.obeliskHeight + 0.35;
      light.intensity = fireflies.enabled
        ? 0.75 + nightBoost * 0.95 + surge * 1.2
        : 0;
    }

    // Update golden obelisk motes InstancedMesh
    const motesMesh = obeliskMotesInstancedRef.current;
    if (motesMesh) {
      motesMesh.visible = fireflies.enabled;
      if (fireflies.enabled) {
        const matrixCount = writeObeliskMoteMatrices(
          fireflies,
          motesMesh.instanceMatrix.array as Float32Array,
          transformOptionsRef.current,
        );
        motesMesh.count = matrixCount;
        motesMesh.instanceMatrix.needsUpdate = true;

        if (motesMesh.instanceColor) {
          writeObeliskMoteColors(
            fireflies,
            motesMesh.instanceColor.array as Float32Array,
          );
          motesMesh.instanceColor.needsUpdate = true;
        }
      }
    }

    // Update turquoise spring fireflies InstancedMesh
    const fireflyMesh = springFirefliesInstancedRef.current;
    if (fireflyMesh) {
      fireflyMesh.visible = fireflies.enabled;
      if (fireflies.enabled) {
        const matrixCount = writeSpringFireflyMatrices(
          fireflies,
          fireflyMesh.instanceMatrix.array as Float32Array,
          transformOptionsRef.current,
        );
        fireflyMesh.count = matrixCount;
        fireflyMesh.instanceMatrix.needsUpdate = true;

        if (fireflyMesh.instanceColor) {
          writeSpringFireflyColors(
            fireflies,
            fireflyMesh.instanceColor.array as Float32Array,
          );
          fireflyMesh.instanceColor.needsUpdate = true;
        }
      }
    }
  });

  return (
    <group name="living_luminous_fireflies_3d">
      {/* Central Ancient Obelisk Monolith Spire */}
      <group
        name="ancient_obelisk_monolith"
        position={[
          fireflies.obeliskAnchorX,
          fireflies.obeliskAnchorY,
          fireflies.obeliskAnchorZ,
        ]}
      >
        <mesh
          ref={obeliskPedestalMeshRef}
          geometry={pedestalGeo}
          material={stoneMat}
          castShadow
          receiveShadow
        />
        <mesh
          ref={obeliskShaftMeshRef}
          geometry={shaftGeo}
          material={stoneMat}
          castShadow
          receiveShadow
        />
        <mesh
          ref={obeliskPyramidionMeshRef}
          geometry={pyramidionGeo}
          material={goldMat}
          castShadow
          receiveShadow
        />
        <mesh
          ref={obeliskCrystalMeshRef}
          position={[0, fireflies.obeliskHeight + 0.35, 0]}
          geometry={crystalGeo}
          material={crystalMat}
        />
        <pointLight
          ref={obeliskLightRef}
          position={[0, fireflies.obeliskHeight + 0.35, 0]}
          color="#ffd54f"
          intensity={fireflies.enabled ? 0.95 : 0}
          distance={11.0}
          decay={2}
        />
      </group>

      {/* Instanced Golden Obelisk Motes */}
      <instancedMesh
        ref={obeliskMotesInstancedRef}
        args={[moteGeo, moteMat, MAX_OBELISK_MOTES]}
        frustumCulled={false}
        renderOrder={5}
      />

      {/* Instanced Turquoise Spring Fireflies */}
      <instancedMesh
        ref={springFirefliesInstancedRef}
        args={[fireflyGeo, fireflyMat, MAX_SPRING_FIREFLIES]}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  );
};

export default LivingLuminousFireflies3D;
