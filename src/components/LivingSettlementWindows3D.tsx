import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { LivingDayNightPaletteState } from '../utils/livingDayNightPaletteEngine';
import {
  COTTAGE_WINDOW_ANCHORS,
  disposeLivingSettlementWindowsResources,
  HALL_WINDOW_ANCHORS,
  type LivingSettlementWindowsState,
  MAX_SETTLEMENT_STRUCTURES,
  MAX_SETTLEMENT_WINDOWS,
  stepLivingSettlementWindows,
  writeSettlementCottageMatrices,
  writeSettlementHallMatrices,
  writeSettlementWindowGlowColors,
  writeSettlementWindowHaloMatrices,
  writeSettlementWindowPaneMatrices,
  applySnowToSettlementRoofs,
} from '../utils/livingSettlementWindowsEngine';
import type { LivingSnowAccumulationState } from '../utils/livingSnowAccumulationEngine';

export interface LivingSettlementWindows3DProps {
  grid: LivingTerrainGrid;
  settlementWindows: LivingSettlementWindowsState;
  dayNight?: LivingDayNightPaletteState;
  atmosphere?: LivingAtmosphereState;
  snow?: LivingSnowAccumulationState;
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  enableShadows?: boolean;
}


const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const COTTAGE_TINT_PALETTE = [
  '#ffffff',
  '#f8eee6',
  '#f5e6de',
  '#fbf3ec',
] as const;

const HALL_TINT_PALETTE = [
  '#ffffff',
  '#f7efe5',
] as const;

function pushTri(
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

function pushQuad(
  positions: number[],
  colors: number[],
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  cBottom: readonly [number, number, number],
  cTop: readonly [number, number, number],
): void {
  pushTri(
    positions,
    colors,
    ax, ay, az, cBottom[0], cBottom[1], cBottom[2],
    bx, by, bz, cBottom[0], cBottom[1], cBottom[2],
    cx, cy, cz, cTop[0], cTop[1], cTop[2],
  );
  pushTri(
    positions,
    colors,
    ax, ay, az, cBottom[0], cBottom[1], cBottom[2],
    cx, cy, cz, cTop[0], cTop[1], cTop[2],
    dx, dy, dz, cTop[0], cTop[1], cTop[2],
  );
}

function appendBox(
  positions: number[],
  colors: number[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  cBottom: readonly [number, number, number],
  cTop: readonly [number, number, number],
  includeBottom = false,
): void {
  // Front (+Z)
  pushQuad(
    positions, colors,
    minX, minY, maxZ,
    maxX, minY, maxZ,
    maxX, maxY, maxZ,
    minX, maxY, maxZ,
    cBottom, cTop,
  );
  // Back (-Z)
  pushQuad(
    positions, colors,
    maxX, minY, minZ,
    minX, minY, minZ,
    minX, maxY, minZ,
    maxX, maxY, minZ,
    cBottom, cTop,
  );
  // Right (+X)
  pushQuad(
    positions, colors,
    maxX, minY, maxZ,
    maxX, minY, minZ,
    maxX, maxY, minZ,
    maxX, maxY, maxZ,
    cBottom, cTop,
  );
  // Left (-X)
  pushQuad(
    positions, colors,
    minX, minY, minZ,
    minX, minY, maxZ,
    minX, maxY, maxZ,
    minX, maxY, minZ,
    cBottom, cTop,
  );
  // Top (+Y)
  pushQuad(
    positions, colors,
    minX, maxY, maxZ,
    maxX, maxY, maxZ,
    maxX, maxY, minZ,
    minX, maxY, minZ,
    cTop, cTop,
  );
  if (includeBottom) {
    pushQuad(
      positions, colors,
      minX, minY, minZ,
      maxX, minY, minZ,
      maxX, minY, maxZ,
      minX, minY, maxZ,
      cBottom, cBottom,
    );
  }
}

function appendGableRoof(
  positions: number[],
  colors: number[],
  halfW: number,
  halfD: number,
  yEave: number,
  yRidge: number,
  eaveColor: readonly [number, number, number],
  ridgeColor: readonly [number, number, number],
  gableColor: readonly [number, number, number],
  centerY = 0,
): void {
  const eY = yEave + centerY;
  const rY = yRidge + centerY;

  // Front roof slope (+Z)
  pushQuad(
    positions, colors,
    -halfW, eY, halfD,
    halfW, eY, halfD,
    halfW, rY, 0,
    -halfW, rY, 0,
    eaveColor, ridgeColor,
  );
  // Back roof slope (-Z)
  pushQuad(
    positions, colors,
    halfW, eY, -halfD,
    -halfW, eY, -halfD,
    -halfW, rY, 0,
    halfW, rY, 0,
    eaveColor, ridgeColor,
  );
  // Underside eaves closure
  pushQuad(
    positions, colors,
    -halfW, eY, -halfD,
    halfW, eY, -halfD,
    halfW, eY, halfD,
    -halfW, eY, halfD,
    gableColor, gableColor,
  );
  // Right gable (+X)
  pushTri(
    positions, colors,
    halfW * 0.9, eY, halfD * 0.88, gableColor[0], gableColor[1], gableColor[2],
    halfW * 0.9, eY, -halfD * 0.88, gableColor[0], gableColor[1], gableColor[2],
    halfW * 0.9, rY, 0, ridgeColor[0] * 0.85, ridgeColor[1] * 0.85, ridgeColor[2] * 0.85,
  );
  // Left gable (-X)
  pushTri(
    positions, colors,
    -halfW * 0.9, eY, -halfD * 0.88, gableColor[0], gableColor[1], gableColor[2],
    -halfW * 0.9, eY, halfD * 0.88, gableColor[0], gableColor[1], gableColor[2],
    -halfW * 0.9, rY, 0, ridgeColor[0] * 0.85, ridgeColor[1] * 0.85, ridgeColor[2] * 0.85,
  );
}

function appendWindowFrameForAnchor(
  positions: number[],
  colors: number[],
  localX: number,
  localY: number,
  localZ: number,
  localYaw: number,
  width: number,
  height: number,
  frameRgb: readonly [number, number, number],
): void {
  const framePadW = width * 0.5 + 0.022;
  const framePadH = height * 0.5 + 0.022;
  const cosY = Math.cos(localYaw);
  const sinY = Math.sin(localYaw);

  // Thin frame plate mounted slightly proud of wall and behind the glowing window pane
  const p = [
    [-framePadW, -framePadH, 0.002],
    [framePadW, -framePadH, 0.002],
    [framePadW, framePadH, 0.002],
    [-framePadW, framePadH, 0.002],
  ] as const;

  const wPts: Array<[number, number, number]> = [];
  for (let i = 0; i < p.length; i += 1) {
    const lx = p[i][0];
    const ly = p[i][1];
    const lz = p[i][2];
    const rx = localX + lx * cosY + lz * sinY;
    const ry = localY + ly;
    const rz = localZ - lx * sinY + lz * cosY;
    wPts.push([rx, ry, rz]);
  }

  pushQuad(
    positions, colors,
    wPts[0][0], wPts[0][1], wPts[0][2],
    wPts[1][0], wPts[1][1], wPts[1][2],
    wPts[2][0], wPts[2][1], wPts[2][2],
    wPts[3][0], wPts[3][1], wPts[3][2],
    frameRgb, frameRgb,
  );
}

/**
 * Builds a composite multi-part low-poly Red-Roofed Cottage BufferGeometry pivoted at y = 0:
 * (1) Stone foundation plinth, (2) Plaster & timber walls + door,
 * (3) Steep pitched red terracotta gable roof, (4) Stone chimney + dark timber window frames.
 */
export function createSettlementCottageGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const stoneDark: readonly [number, number, number] = [0.36, 0.39, 0.43];
  const stoneTop: readonly [number, number, number] = [0.51, 0.54, 0.56];
  const wallBottom: readonly [number, number, number] = [0.80, 0.74, 0.65];
  const wallTop: readonly [number, number, number] = [0.93, 0.88, 0.79];
  const timberDark: readonly [number, number, number] = [0.34, 0.21, 0.12];
  const timberLight: readonly [number, number, number] = [0.46, 0.29, 0.17];
  const roofEave: readonly [number, number, number] = [0.68, 0.17, 0.14];
  const roofRidge: readonly [number, number, number] = [0.87, 0.28, 0.20];

  // 1. Stone foundation plinth embedded -0.14 below y = 0 so slopes never leave floating corners
  appendBox(positions, colors, -0.36, 0.36, -0.14, 0.12, -0.30, 0.30, stoneDark, stoneTop);

  // 2. Main plaster cottage body
  appendBox(positions, colors, -0.31, 0.31, 0.12, 0.52, -0.25, 0.25, wallBottom, wallTop);

  // 3. Corner timber posts & front oak door
  appendBox(positions, colors, -0.06, 0.06, 0.12, 0.39, 0.246, 0.268, timberDark, timberLight);
  appendBox(positions, colors, -0.32, -0.28, 0.12, 0.52, 0.22, 0.26, timberDark, timberLight);
  appendBox(positions, colors, 0.28, 0.32, 0.12, 0.52, 0.22, 0.26, timberDark, timberLight);

  // 4. Steep red terracotta pitched gable roof
  appendGableRoof(positions, colors, 0.39, 0.33, 0.50, 0.89, roofEave, roofRidge, wallTop);

  // 5. Stone chimney stack on rear-right slope
  appendBox(positions, colors, 0.15, 0.25, 0.62, 0.98, -0.17, -0.07, stoneDark, stoneTop);

  // 6. Dark timber window frames aligned with COTTAGE_WINDOW_ANCHORS
  for (let i = 0; i < COTTAGE_WINDOW_ANCHORS.length; i += 1) {
    const a = COTTAGE_WINDOW_ANCHORS[i];
    appendWindowFrameForAnchor(
      positions, colors,
      a.localX, a.localY, a.localZ, a.localYaw, a.width, a.height, timberDark,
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
 * Builds a composite multi-part low-poly Civic / Village Hall BufferGeometry pivoted at y = 0:
 * (1) Stepped stone terrace & entrance stairs, (2) Sandstone & timber hall walls + arched oak doors,
 * (3) Double-tiered red terracotta roof, (4) Upper clerestory lantern cupola + bronze finial.
 */
export function createSettlementHallGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const stoneDark: readonly [number, number, number] = [0.35, 0.38, 0.43];
  const stoneTop: readonly [number, number, number] = [0.54, 0.56, 0.60];
  const wallBottom: readonly [number, number, number] = [0.83, 0.77, 0.66];
  const wallTop: readonly [number, number, number] = [0.95, 0.90, 0.81];
  const timberDark: readonly [number, number, number] = [0.32, 0.19, 0.11];
  const timberLight: readonly [number, number, number] = [0.47, 0.29, 0.16];
  const roofEave: readonly [number, number, number] = [0.64, 0.15, 0.13];
  const roofRidge: readonly [number, number, number] = [0.85, 0.25, 0.18];
  const bronzeAccent: readonly [number, number, number] = [0.82, 0.64, 0.28];

  // 1. Broad stone terrace plinth & entrance porch step
  appendBox(positions, colors, -0.56, 0.56, -0.16, 0.16, -0.44, 0.44, stoneDark, stoneTop);
  appendBox(positions, colors, -0.18, 0.18, -0.08, 0.14, 0.44, 0.52, stoneDark, stoneTop);

  // 2. Main sandstone & timber hall walls
  appendBox(positions, colors, -0.48, 0.48, 0.16, 0.68, -0.36, 0.36, wallBottom, wallTop);

  // 3. Timber pilasters & grand double doors
  appendBox(positions, colors, -0.10, 0.10, 0.16, 0.50, 0.355, 0.385, timberDark, timberLight);
  appendBox(positions, colors, -0.495, -0.45, 0.16, 0.68, 0.33, 0.375, timberDark, timberLight);
  appendBox(positions, colors, 0.45, 0.495, 0.16, 0.68, 0.33, 0.375, timberDark, timberLight);

  // 4. Main pitched red roof
  appendGableRoof(positions, colors, 0.57, 0.45, 0.66, 1.03, roofEave, roofRidge, wallTop);

  // 5. Upper clerestory lantern tower & second-tier cupola roof + bronze spire
  appendBox(positions, colors, -0.21, 0.21, 0.68, 0.98, -0.18, 0.18, wallBottom, wallTop);
  appendGableRoof(positions, colors, 0.27, 0.24, 0.96, 1.24, roofEave, roofRidge, wallTop);
  appendBox(positions, colors, -0.025, 0.025, 1.22, 1.36, -0.025, 0.025, bronzeAccent, bronzeAccent);

  // 6. Dark timber window frames aligned with HALL_WINDOW_ANCHORS
  for (let i = 0; i < HALL_WINDOW_ANCHORS.length; i += 1) {
    const a = HALL_WINDOW_ANCHORS[i];
    appendWindowFrameForAnchor(
      positions, colors,
      a.localX, a.localY, a.localZ, a.localYaw, a.width, a.height, timberDark,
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
 * Builds a low-poly beveled window pane geometry (unit 1x1 centered at origin, +Z outward)
 * with brighter inner hearth gradient so per-instance warm glow colors read crisply.
 */
export function createSettlementWindowPaneGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];

  const centerCol: readonly [number, number, number] = [1.0, 1.0, 1.0];
  const edgeCol: readonly [number, number, number] = [0.84, 0.74, 0.64];

  const hw = 0.5;
  const hh = 0.5;
  const zFront = 0.016;
  const zBack = 0.0;

  // Center-to-edge radial 4-triangle front pane for subtle hearth warmth falloff
  pushTri(positions, colors, 0, 0, zFront, centerCol[0], centerCol[1], centerCol[2], -hw, -hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2], hw, -hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2]);
  pushTri(positions, colors, 0, 0, zFront, centerCol[0], centerCol[1], centerCol[2], hw, -hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2], hw, hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2]);
  pushTri(positions, colors, 0, 0, zFront, centerCol[0], centerCol[1], centerCol[2], hw, hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2], -hw, hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2]);
  pushTri(positions, colors, 0, 0, zFront, centerCol[0], centerCol[1], centerCol[2], -hw, hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2], -hw, -hh, zFront, edgeCol[0], edgeCol[1], edgeCol[2]);

  // Subtle side depth lips so grazing camera angles see solid warm panes
  pushQuad(positions, colors, hw, -hh, zFront, hw, -hh, zBack, hw, hh, zBack, hw, hh, zFront, edgeCol, edgeCol);
  pushQuad(positions, colors, -hw, -hh, zBack, -hw, -hh, zFront, -hw, hh, zFront, -hw, hh, zBack, edgeCol, edgeCol);
  pushQuad(positions, colors, -hw, hh, zFront, hw, hh, zFront, hw, hh, zBack, -hw, hh, zBack, edgeCol, edgeCol);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a feathered 8-sided additive glow halo disc with warm orange center
 * fading to pure black (transparent under AdditiveBlending) at outer perimeter.
 */
export function createSettlementWindowHaloGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 8;
  const radius = 0.72;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    pushTri(
      positions, colors,
      0, 0, 0, 1.0, 0.56, 0.16,
      Math.cos(a0) * radius, Math.sin(a0) * radius, 0, 0, 0, 0,
      Math.cos(a1) * radius, Math.sin(a1) * radius, 0, 0, 0, 0,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingSettlementWindows3D: React.FC<LivingSettlementWindows3DProps> = ({
  grid,
  settlementWindows,
  dayNight,
  atmosphere,
  snow,
  stepSimulation = false,
  prefersReducedMotion = false,
  enableShadows = true,
}) => {
  const cottageMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const hallMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const windowPaneMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const windowHaloMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const plazaLightRef = useRef<THREE.PointLight | null>(null);
  const prevPaneCountRef = useRef(0);
  const prevHaloCountRef = useRef(0);

  const cottageGeo = useMemo(() => createSettlementCottageGeometry(), []);
  const hallGeo = useMemo(() => createSettlementHallGeometry(), []);
  const windowPaneGeo = useMemo(() => createSettlementWindowPaneGeometry(), []);
  const windowHaloGeo = useMemo(() => createSettlementWindowHaloGeometry(), []);

  const buildingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.82,
        metalness: 0.05,
        flatShading: true,
      }),
    [],
  );

  const windowPaneMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        toneMapped: false,
      }),
    [],
  );

  const windowHaloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  );

  // Seed static instanceColor buffers once so per-frame color writes remain zero-allocation
  useEffect(() => {
    const tint = new THREE.Color();

    const cottages = cottageMeshRef.current;
    if (cottages) {
      for (let i = 0; i < MAX_SETTLEMENT_STRUCTURES; i += 1) {
        tint.set(COTTAGE_TINT_PALETTE[i % COTTAGE_TINT_PALETTE.length]);
        cottages.setColorAt(i, tint);
      }
      if (cottages.instanceColor) {
        cottages.instanceColor.needsUpdate = true;
      }
    }

    const halls = hallMeshRef.current;
    if (halls) {
      for (let i = 0; i < MAX_SETTLEMENT_STRUCTURES; i += 1) {
        tint.set(HALL_TINT_PALETTE[i % HALL_TINT_PALETTE.length]);
        halls.setColorAt(i, tint);
      }
      if (halls.instanceColor) {
        halls.instanceColor.needsUpdate = true;
      }
    }

    const panes = windowPaneMeshRef.current;
    if (panes) {
      tint.setRGB(0.15, 0.21, 0.27);
      for (let i = 0; i < MAX_SETTLEMENT_WINDOWS; i += 1) {
        panes.setColorAt(i, tint);
      }
      if (panes.instanceColor) {
        panes.instanceColor.needsUpdate = true;
      }
    }
  }, []);

  useEffect(() => {
    const snowInt = snow ? snow.averageSnowDepth01 : (atmosphere?.snowIntensity01 ?? 0);
    applySnowToSettlementRoofs(cottageGeo, hallGeo, snowInt);
  }, [snow, atmosphere?.snowIntensity01, cottageGeo, hallGeo]);

  // Write static cottage/hall/window transforms whenever settlement placements rebuild
  useEffect(() => {
    const cottages = cottageMeshRef.current;
    if (cottages) {
      cottages.count = writeSettlementCottageMatrices(
        settlementWindows,
        cottages.instanceMatrix.array as Float32Array,
      );
      cottages.instanceMatrix.needsUpdate = true;
      cottages.computeBoundingSphere();
    }

    const halls = hallMeshRef.current;
    if (halls) {
      halls.count = writeSettlementHallMatrices(
        settlementWindows,
        halls.instanceMatrix.array as Float32Array,
      );
      halls.instanceMatrix.needsUpdate = true;
      halls.computeBoundingSphere();
    }

    const panes = windowPaneMeshRef.current;
    if (panes) {
      panes.count = writeSettlementWindowPaneMatrices(
        settlementWindows,
        panes.instanceMatrix.array as Float32Array,
      );
      panes.instanceMatrix.needsUpdate = true;
      panes.computeBoundingSphere();
    }
  }, [settlementWindows, settlementWindows.activeBuildingCount, settlementWindows.enabled]);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingSettlementWindowsResources(
        cottageGeo,
        hallGeo,
        windowPaneGeo,
        windowHaloGeo,
        buildingMat,
        windowPaneMat,
        windowHaloMat,
      );
    },
    [
      cottageGeo,
      hallGeo,
      windowPaneGeo,
      windowHaloGeo,
      buildingMat,
      windowPaneMat,
      windowHaloMat,
    ],
  );

  // Reusable step options object (zero allocation in useFrame)
  const stepOptionsRef = useRef({
    dayNight: dayNight ?? null,
    atmosphere: atmosphere ?? null,
    prefersReducedMotion,
  });
  stepOptionsRef.current.dayNight = dayNight ?? null;
  stepOptionsRef.current.atmosphere = atmosphere ?? null;
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const lastEnabledRef = useRef<boolean>(settlementWindows.enabled);

  useFrame((_, delta) => {
    if (stepSimulation) {
      stepLivingSettlementWindows(grid, settlementWindows, delta, stepOptionsRef.current);
    }

    const cottages = cottageMeshRef.current;
    const halls = hallMeshRef.current;
    const panes = windowPaneMeshRef.current;
    const halos = windowHaloMeshRef.current;

    if (lastEnabledRef.current !== settlementWindows.enabled) {
      lastEnabledRef.current = settlementWindows.enabled;
      if (cottages) {
        cottages.count = writeSettlementCottageMatrices(
          settlementWindows,
          cottages.instanceMatrix.array as Float32Array,
        );
        cottages.instanceMatrix.needsUpdate = true;
      }
      if (halls) {
        halls.count = writeSettlementHallMatrices(
          settlementWindows,
          halls.instanceMatrix.array as Float32Array,
        );
        halls.instanceMatrix.needsUpdate = true;
      }
      if (panes) {
        panes.count = writeSettlementWindowPaneMatrices(
          settlementWindows,
          panes.instanceMatrix.array as Float32Array,
        );
        panes.instanceMatrix.needsUpdate = true;
      }
    }

    if (panes && panes.instanceColor) {
      const colorCount = writeSettlementWindowGlowColors(
        settlementWindows,
        panes.instanceColor.array as Float32Array,
        prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
      );
      panes.count = colorCount;
      if (colorCount > 0 || prevPaneCountRef.current > 0) {
        panes.instanceColor.needsUpdate = true;
        prevPaneCountRef.current = colorCount;
      }
    }

    if (halos) {
      windowHaloMat.opacity = settlementWindows.enabled
        ? 0.14 + settlementWindows.averageWindowGlow01 * 0.36
        : 0;
      const nextHaloCount = writeSettlementWindowHaloMatrices(
        settlementWindows,
        halos.instanceMatrix.array as Float32Array,
        prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
      );
      halos.count = nextHaloCount;
      if (nextHaloCount > 0 || prevHaloCountRef.current > 0) {
        halos.instanceMatrix.needsUpdate = true;
        prevHaloCountRef.current = nextHaloCount;
      }
    }

    const plazaLight = plazaLightRef.current;
    if (plazaLight) {
      plazaLight.position.set(
        settlementWindows.plazaAnchorX,
        settlementWindows.plazaAnchorY,
        settlementWindows.plazaAnchorZ,
      );
      plazaLight.intensity = settlementWindows.enabled
        ? settlementWindows.averageWindowGlow01 * 1.15
        : 0;
    }
  });

  return (
    <group name="living_settlement_windows_3d">
      <instancedMesh
        ref={cottageMeshRef}
        args={[cottageGeo, buildingMat, MAX_SETTLEMENT_STRUCTURES]}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
        frustumCulled={false}
      />
      <instancedMesh
        ref={hallMeshRef}
        args={[hallGeo, buildingMat, MAX_SETTLEMENT_STRUCTURES]}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
        frustumCulled={false}
      />
      <instancedMesh
        ref={windowPaneMeshRef}
        args={[windowPaneGeo, windowPaneMat, MAX_SETTLEMENT_WINDOWS]}
        frustumCulled={false}
        renderOrder={3}
      />
      <instancedMesh
        ref={windowHaloMeshRef}
        args={[windowHaloGeo, windowHaloMat, MAX_SETTLEMENT_WINDOWS]}
        frustumCulled={false}
        renderOrder={4}
      />
      <pointLight
        ref={plazaLightRef}
        position={[
          settlementWindows.plazaAnchorX,
          settlementWindows.plazaAnchorY,
          settlementWindows.plazaAnchorZ,
        ]}
        color="#ff9b3d"
        intensity={settlementWindows.enabled ? settlementWindows.averageWindowGlow01 * 1.15 : 0}
        distance={9.5}
        decay={2}
      />
    </group>
  );
};

export default LivingSettlementWindows3D;
