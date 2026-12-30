import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import {
  BLOSSOMS_PER_CELL,
  disposeLivingSoilMoistureResources,
  GRASS_TUFTS_PER_CELL,
  LivingSoilMoistureState,
  MAX_SHORELINE_FLORA_CELLS,
  stepLivingSoilMoisture,
  writeLushGrassTuftMatrices,
  writeShorelineBlossomMatrices,
} from '../utils/livingSoilMoistureEngine';

export interface LivingSoilMoistureFlora3DProps {
  grid: LivingTerrainGrid;
  moisture: LivingSoilMoistureState;
  flow?: LivingWaterFlowState;
  waterLevel?: number;
  minTerrainAboveWaterMargin?: number;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  enableShadows?: boolean;
}

const GRASS_INSTANCE_CAPACITY = MAX_SHORELINE_FLORA_CELLS * GRASS_TUFTS_PER_CELL;
const BLOSSOM_INSTANCE_CAPACITY = MAX_SHORELINE_FLORA_CELLS * BLOSSOMS_PER_CELL;

const GRASS_TINT_PALETTE = [
  '#8be27a',
  '#74d66d',
  '#9ee884',
  '#66c977',
  '#a9eb90',
] as const;

const BLOSSOM_TINT_PALETTE = [
  '#fff5cc',
  '#ffe58f',
  '#d8fff5',
  '#ffd9b3',
] as const;

/**
 * Builds a bottom-pivoted, 4-blade fanned Low-Poly grass tuft BufferGeometry
 * with vertical gradient vertex colors (deep emerald root -> sunlit leaf tips).
 */
export function createLushGrassTuftGeometry(): THREE.BufferGeometry {
  const bladeConfigs = [
    { angle: 0.15, tilt: 0.34, height: 1.05, halfWidth: 0.19, radialOffset: 0.06 },
    { angle: 1.62, tilt: 0.42, height: 0.92, halfWidth: 0.18, radialOffset: 0.07 },
    { angle: 3.24, tilt: 0.38, height: 1.12, halfWidth: 0.2, radialOffset: 0.05 },
    { angle: 4.82, tilt: 0.46, height: 0.84, halfWidth: 0.17, radialOffset: 0.08 },
  ];

  // Each blade uses 2 segments (quad + tip triangle = 3 triangles = 9 vertices)
  const verticesPerBlade = 9;
  const totalVertices = bladeConfigs.length * verticesPerBlade;
  const positions = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);

  const rootR = 0.17;
  const rootG = 0.46;
  const rootB = 0.22;
  const midR = 0.29;
  const midG = 0.68;
  const midB = 0.29;
  const tipR = 0.56;
  const tipG = 0.87;
  const tipB = 0.38;

  let vOffset = 0;

  const pushVertex = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
  ): void => {
    positions[vOffset] = x;
    positions[vOffset + 1] = y;
    positions[vOffset + 2] = z;
    colors[vOffset] = r;
    colors[vOffset + 1] = g;
    colors[vOffset + 2] = b;
    vOffset += 3;
  };

  for (let i = 0; i < bladeConfigs.length; i += 1) {
    const cfg = bladeConfigs[i];
    const cosA = Math.cos(cfg.angle);
    const sinA = Math.sin(cfg.angle);
    // Tangent perpendicular to blade outward direction
    const tanX = -sinA;
    const tanZ = cosA;

    const baseCx = cosA * cfg.radialOffset;
    const baseCz = sinA * cfg.radialOffset;
    const midOut = cfg.radialOffset + cfg.tilt * 0.42;
    const tipOut = cfg.radialOffset + cfg.tilt;
    const midY = cfg.height * 0.54;
    const tipY = cfg.height;
    const midHalfW = cfg.halfWidth * 0.58;

    const bLx = baseCx - tanX * cfg.halfWidth;
    const bLz = baseCz - tanZ * cfg.halfWidth;
    const bRx = baseCx + tanX * cfg.halfWidth;
    const bRz = baseCz + tanZ * cfg.halfWidth;

    const mLx = cosA * midOut - tanX * midHalfW;
    const mLz = sinA * midOut - tanZ * midHalfW;
    const mRx = cosA * midOut + tanX * midHalfW;
    const mRz = sinA * midOut + tanZ * midHalfW;

    const tX = cosA * tipOut;
    const tZ = sinA * tipOut;

    // Lower blade triangle 1
    pushVertex(bLx, 0, bLz, rootR, rootG, rootB);
    pushVertex(bRx, 0, bRz, rootR, rootG, rootB);
    pushVertex(mRx, midY, mRz, midR, midG, midB);

    // Lower blade triangle 2
    pushVertex(bLx, 0, bLz, rootR, rootG, rootB);
    pushVertex(mRx, midY, mRz, midR, midG, midB);
    pushVertex(mLx, midY, mLz, midR, midG, midB);

    // Tapered upper tip triangle
    pushVertex(mLx, midY, mLz, midR, midG, midB);
    pushVertex(mRx, midY, mRz, midR, midG, midB);
    pushVertex(tX, tipY, tZ, tipR, tipG, tipB);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a bottom-pivoted Low-Poly shoreline wildflower / reed blossom geometry
 * combining a slender green stem and a 5-petal faceted lotus crown.
 */
export function createShorelineBlossomGeometry(): THREE.BufferGeometry {
  const petalCount = 5;
  // 2 crossed stem quads (4 triangles = 12 verts) + 5 diamond petals (10 triangles = 30 verts)
  const totalVertices = 12 + petalCount * 6;
  const positions = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);

  let vOffset = 0;
  const pushVertex = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
  ): void => {
    positions[vOffset] = x;
    positions[vOffset + 1] = y;
    positions[vOffset + 2] = z;
    colors[vOffset] = r;
    colors[vOffset + 1] = g;
    colors[vOffset + 2] = b;
    vOffset += 3;
  };

  const stemHeight = 0.86;
  const stemHalfW = 0.055;
  const stemBase = [0.18, 0.48, 0.24] as const;
  const stemTop = [0.34, 0.72, 0.34] as const;

  // Stem plane X
  pushVertex(-stemHalfW, 0, 0, stemBase[0], stemBase[1], stemBase[2]);
  pushVertex(stemHalfW, 0, 0, stemBase[0], stemBase[1], stemBase[2]);
  pushVertex(stemHalfW * 0.7, stemHeight, 0, stemTop[0], stemTop[1], stemTop[2]);

  pushVertex(-stemHalfW, 0, 0, stemBase[0], stemBase[1], stemBase[2]);
  pushVertex(stemHalfW * 0.7, stemHeight, 0, stemTop[0], stemTop[1], stemTop[2]);
  pushVertex(-stemHalfW * 0.7, stemHeight, 0, stemTop[0], stemTop[1], stemTop[2]);

  // Stem plane Z
  pushVertex(0, 0, -stemHalfW, stemBase[0], stemBase[1], stemBase[2]);
  pushVertex(0, 0, stemHalfW, stemBase[0], stemBase[1], stemBase[2]);
  pushVertex(0, stemHeight, stemHalfW * 0.7, stemTop[0], stemTop[1], stemTop[2]);

  pushVertex(0, 0, -stemHalfW, stemBase[0], stemBase[1], stemBase[2]);
  pushVertex(0, stemHeight, stemHalfW * 0.7, stemTop[0], stemTop[1], stemTop[2]);
  pushVertex(0, stemHeight, -stemHalfW * 0.7, stemTop[0], stemTop[1], stemTop[2]);

  // 5-petal faceted crown
  const coreColor = [0.98, 0.84, 0.36] as const;
  const petalTipColor = [1.0, 0.98, 0.92] as const;
  const petalLength = 0.34;
  const petalWidth = 0.14;
  const crownBaseY = stemHeight - 0.04;
  const crownTipY = stemHeight + 0.16;

  for (let p = 0; p < petalCount; p += 1) {
    const angle = (p / petalCount) * Math.PI * 2;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const tanX = -sinA;
    const tanZ = cosA;

    const midX = cosA * petalLength * 0.55;
    const midZ = sinA * petalLength * 0.55;
    const tipX = cosA * petalLength;
    const tipZ = sinA * petalLength;

    const leftX = midX - tanX * petalWidth;
    const leftZ = midZ - tanZ * petalWidth;
    const rightX = midX + tanX * petalWidth;
    const rightZ = midZ + tanZ * petalWidth;
    const midY = (crownBaseY + crownTipY) * 0.52;

    // Inner diamond triangle
    pushVertex(0, crownBaseY, 0, coreColor[0], coreColor[1], coreColor[2]);
    pushVertex(rightX, midY, rightZ, petalTipColor[0], petalTipColor[1], petalTipColor[2]);
    pushVertex(leftX, midY, leftZ, petalTipColor[0], petalTipColor[1], petalTipColor[2]);

    // Outer diamond tip triangle
    pushVertex(leftX, midY, leftZ, petalTipColor[0], petalTipColor[1], petalTipColor[2]);
    pushVertex(rightX, midY, rightZ, petalTipColor[0], petalTipColor[1], petalTipColor[2]);
    pushVertex(tipX, crownTipY, tipZ, petalTipColor[0], petalTipColor[1], petalTipColor[2]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export const LivingSoilMoistureFlora3D: React.FC<LivingSoilMoistureFlora3DProps> = ({
  grid,
  moisture,
  flow,
  waterLevel,
  minTerrainAboveWaterMargin = 0.15,
  stepSimulation = false,
  prefersReducedMotion = false,
  enableShadows = true,
}) => {
  const grassMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const blossomMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevGrassCountRef = useRef(0);
  const prevBlossomCountRef = useRef(0);

  // Reusable options refs (zero per-frame heap allocations)
  const stepOptionsRef = useRef<{
    waterLevel?: number;
    minTerrainAboveWaterMargin?: number;
  }>({
    waterLevel,
    minTerrainAboveWaterMargin,
  });
  stepOptionsRef.current.waterLevel = waterLevel;
  stepOptionsRef.current.minTerrainAboveWaterMargin = minTerrainAboveWaterMargin;

  const floraWriteOptionsRef = useRef<{
    prefersReducedMotion: boolean;
    flow: LivingWaterFlowState | null;
    waterLevel?: number;
    minTerrainAboveWaterMargin?: number;
  }>({
    prefersReducedMotion,
    flow: flow ?? null,
    waterLevel,
    minTerrainAboveWaterMargin,
  });
  floraWriteOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  floraWriteOptionsRef.current.flow = flow ?? null;
  floraWriteOptionsRef.current.waterLevel = waterLevel;
  floraWriteOptionsRef.current.minTerrainAboveWaterMargin = minTerrainAboveWaterMargin;

  const grassGeometry = useMemo(createLushGrassTuftGeometry, []);
  const grassMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    [],
  );

  const blossomGeometry = useMemo(createShorelineBlossomGeometry, []);
  const blossomMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.5,
        metalness: 0.04,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    [],
  );

  // Initialize deterministic per-instance tint variations once (zero per-frame allocations)
  useEffect(() => {
    const tint = new THREE.Color();
    const grassMesh = grassMeshRef.current;
    if (grassMesh) {
      for (let i = 0; i < GRASS_INSTANCE_CAPACITY; i += 1) {
        tint.set(GRASS_TINT_PALETTE[i % GRASS_TINT_PALETTE.length]);
        grassMesh.setColorAt(i, tint);
      }
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      grassMesh.count = 0;
    }

    const blossomMesh = blossomMeshRef.current;
    if (blossomMesh) {
      for (let i = 0; i < BLOSSOM_INSTANCE_CAPACITY; i += 1) {
        tint.set(BLOSSOM_TINT_PALETTE[i % BLOSSOM_TINT_PALETTE.length]);
        blossomMesh.setColorAt(i, tint);
      }
      if (blossomMesh.instanceColor) blossomMesh.instanceColor.needsUpdate = true;
      blossomMesh.count = 0;
    }
  }, []);

  useEffect(
    () => () => {
      disposeLivingSoilMoistureResources(
        grassGeometry,
        grassMaterial,
        blossomGeometry,
        blossomMaterial,
      );
    },
    [grassGeometry, grassMaterial, blossomGeometry, blossomMaterial],
  );

  useFrame(({ clock }, delta) => {
    if (stepSimulation && flow) {
      stepLivingSoilMoisture(grid, flow, moisture, delta, stepOptionsRef.current);
    }

    const elapsedTime = prefersReducedMotion ? 0 : clock.elapsedTime;
    const floraOptions = floraWriteOptionsRef.current;

    const grassMesh = grassMeshRef.current;
    if (grassMesh) {
      const nextGrassCount = writeLushGrassTuftMatrices(
        grid,
        moisture,
        grassMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        floraOptions,
      );
      grassMesh.count = nextGrassCount;
      if (nextGrassCount > 0 || prevGrassCountRef.current > 0) {
        grassMesh.instanceMatrix.needsUpdate = true;
        prevGrassCountRef.current = nextGrassCount;
      }
    }

    const blossomMesh = blossomMeshRef.current;
    if (blossomMesh) {
      const nextBlossomCount = writeShorelineBlossomMatrices(
        grid,
        moisture,
        blossomMesh.instanceMatrix.array as Float32Array,
        elapsedTime,
        floraOptions,
      );
      blossomMesh.count = nextBlossomCount;
      if (nextBlossomCount > 0 || prevBlossomCountRef.current > 0) {
        blossomMesh.instanceMatrix.needsUpdate = true;
        prevBlossomCountRef.current = nextBlossomCount;
      }
    }
  });

  return (
    <group>
      <instancedMesh
        ref={grassMeshRef}
        args={[grassGeometry, grassMaterial, GRASS_INSTANCE_CAPACITY]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={enableShadows}
      />
      <instancedMesh
        ref={blossomMeshRef}
        args={[blossomGeometry, blossomMaterial, BLOSSOM_INSTANCE_CAPACITY]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
};

export default LivingSoilMoistureFlora3D;
