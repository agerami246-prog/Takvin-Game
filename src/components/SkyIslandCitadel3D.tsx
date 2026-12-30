/**
 * @file SkyIslandCitadel3D.tsx
 * @description Lazy-loaded 3D Sky Island Citadel («لنگرگاه اتر و سیتادل معلق»)
 * for Roadmap 4 — Phase 1/50 (Global Phase 131/200).
 *
 * Performance & Engineering Guarantees:
 * - Strictly **+2 Draw Calls** when active (0 Draw Calls before construction / at Lv.1 / Hell / Underwater):
 *   1) Single merged vertex-colored Low-Poly island mesh (inverted rocky underside cone,
 *      turquoise-gold keel crystal veins, emerald plateau, marble terrace, central Aether Anchor spire,
 *      and 4 carved buttresses).
 *   2) Single `InstancedMesh` combining TWO concentric luminous crystal rings (segmented faceted prisms)
 *      plus orbiting floating rocks & crystal shards (scaled by `graphicsQuality` and `ultra_cool`).
 * - Strict Zero-Allocation inside `useFrame` (uses module-level `_skyInstObj` & `_skyInstColor`).
 * - Calibrated emissive glow coordinated with Emissive Bloom Lv.5.
 * - Full `prefersReducedMotion` support and deterministic `.dispose()` on unmount.
 * - Interactive Persian `WorldHtml` badge displaying active altitude mode, drift stability %, and bonus.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WorldHtml } from './WorldHtml';
import { SkyIslandWaves3To4Layer3D } from './SkyIslandWaves3To4Layer3D';
import { SkyIslandWaves5To6Layer3D } from './SkyIslandWaves5To6Layer3D';
import { SkyIslandWaves7To8Layer3D } from './SkyIslandWaves7To8Layer3D';
import { SkyIslandWaves9To10Layer3D } from './SkyIslandWaves9To10Layer3D';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  SKY_ISLAND_ALTITUDE_PRESETS,
  type SkyIslandSnapshot,
} from '../utils/skyIsland/skyIslandCoreEngine';
import {
  SATELLITE_ISLETS_MODE_PRESETS,
  computeSatelliteIsletTransformInto,
  createSatelliteIsletTransformBuffer,
  getSatelliteIsletCountForQuality,
  type SatelliteIsletsSnapshot,
} from '../utils/skyIsland/satelliteIsletsInstancer';

import {
  computeCityDaylightRigInto,
  createCityDaylightRigBuffer,
  type CityDaylightSnapshot,
} from '../utils/skyIsland/cityDaylightEngine';
import {
  computeSkyHorizonPaletteInto,
  computeStylizedCloudTransformInto,
  createSkyHorizonPaletteBuffer,
  createStylizedCloudTransformBuffer,
  getStylizedCloudCountForQuality,
  type StylizedSkyCloudsSnapshot,
} from '../utils/skyIsland/stylizedSkyClouds';
import {
  CITY_ORBITAL_CAMERA_MODE_PRESETS,
  computeOrbitalBeaconTransformInto,
  createOrbitalBeaconTransformBuffer,
  getOrbitalBeaconCountForQuality,
  type CityOrbitalCameraSnapshot,
} from '../utils/skyIsland/cityOrbitalCamera';
import {
  CENTRAL_CANAL_BASE_RADIUS_METERS,
  CENTRAL_CANAL_COPING_SEGMENT_COUNT,
  CENTRAL_CANAL_MODE_PRESETS,
  CENTRAL_CANAL_SLUICE_GATE_COUNT,
  computeCentralCanalShimmerInto,
  createCentralCanalShimmerBuffer,
  type CentralCanalSnapshot,
} from '../utils/skyIsland/centralCanalMesh';

import {
  STYLIZED_WATER_FRAGMENT_SHADER,
  STYLIZED_WATER_MODE_PRESETS,
  STYLIZED_WATER_RING_INNER_RADIUS,
  STYLIZED_WATER_RING_OUTER_RADIUS,
  STYLIZED_WATER_RING_SURFACE_Y,
  STYLIZED_WATER_VERTEX_SHADER,
  computeStylizedWaterUniformsInto,
  createStylizedWaterUniformsBuffer,
  type StylizedWaterSnapshot,
} from '../utils/skyIsland/stylizedWaterShader';

import {
  ARCHED_BRIDGES_ARCH_HEIGHT_METERS,
  ARCHED_BRIDGES_DECK_BASE_Y,
  ARCHED_BRIDGES_MAIN_COUNT,
  ARCHED_BRIDGES_MODE_PRESETS,
  ARCHED_BRIDGES_SECONDARY_COUNT,
  ARCHED_BRIDGES_SPAN_RADIUS_METERS,
  computeArchedBridgesLanternGlowInto,
  createArchedBridgesLanternGlowBuffer,
  type ArchedBridgesSnapshot,
} from '../utils/skyIsland/archedCanalBridges';

import {
  SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS,
  SKY_BRIDGE_ANCHOR_INNER_Y_METERS,
  SKY_BRIDGE_CONNECTORS_MODE_PRESETS,
  computeSkyBridgeGlowInto,
  computeSkyBridgeSpanTransformInto,
  createSkyBridgeGlowBuffer,
  createSkyBridgeSpanTransformBuffer,
  type SkyBridgeConnectorsSnapshot,
} from '../utils/skyIsland/skyBridgeConnectors';

import {
  computeWaterFeatureVisualParamsInto,
  createWaterFeatureVisualParamsBuffer,
  fillWaterFeatureParticlesInto,
  getWaterFeatureParticleCountForQuality,
  type WaterFeatureParticlesSnapshot,
} from '../utils/skyIsland/waterFeatureParticles';

export interface SkyIslandCitadel3DProps {
  worldX: number;
  worldZ: number;
  baseGroundY: number;
  snapshot: SkyIslandSnapshot;
  satelliteSnapshot?: SatelliteIsletsSnapshot | null;
  daylightSnapshot?: CityDaylightSnapshot | null;
  cloudsSnapshot?: StylizedSkyCloudsSnapshot | null;
  orbitalCameraSnapshot?: CityOrbitalCameraSnapshot | null;
  centralCanalSnapshot?: CentralCanalSnapshot | null;
  stylizedWaterSnapshot?: StylizedWaterSnapshot | null;
  archedBridgesSnapshot?: ArchedBridgesSnapshot | null;
  skyBridgesSnapshot?: SkyBridgeConnectorsSnapshot | null;
  waterParticlesSnapshot?: WaterFeatureParticlesSnapshot | null;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  saveId?: string | null;
  onSelectSkyIsland?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _skyInstObj = new THREE.Object3D();
const _skyInstColor = new THREE.Color();
const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();

const _COLOR_TURQUOISE = new THREE.Color('#22d3ee');
const _COLOR_GOLD = new THREE.Color('#fbbf24');
const _COLOR_SLATE_ROCK = new THREE.Color('#475569');
const _COLOR_MOSS_ROCK = new THREE.Color('#334155');
const _COLOR_ICE_CYAN = new THREE.Color('#67e8f9');
const _satTransformBuf = createSatelliteIsletTransformBuffer();
const _satTintColor = new THREE.Color('#ffffff');
const _daylightRigBuf = createCityDaylightRigBuffer();
const _daylightEmissiveColor = new THREE.Color('#fde68a');
const _daylightGroundBounceColor = new THREE.Color('#d9b382');
const _COLOR_BASE_ISLAND_EMISSIVE = new THREE.Color('#000000');
const _cloudTransformBuf = createStylizedCloudTransformBuffer();
const _cloudPaletteBuf = createSkyHorizonPaletteBuffer();
const _cloudTintColor = new THREE.Color('#f8fafc');
const _cloudEmissiveColor = new THREE.Color('#e0f2fe');
const _orbitalBeaconBuf = createOrbitalBeaconTransformBuffer();
const _orbitalBeaconTintColor = new THREE.Color('#a5f3fc');
const _orbitalBeaconEmissiveColor = new THREE.Color('#22d3ee');
const _canalShimmerBuf = createCentralCanalShimmerBuffer();
const _canalEmissiveColor = new THREE.Color('#22d3ee');
const _waterUniformsBuf = createStylizedWaterUniformsBuffer();
const _waterShallowColor = new THREE.Color('#5eead4');
const _waterDeepColor = new THREE.Color('#0284c7');
const _waterFoamColor = new THREE.Color('#f0f9ff');
const _bridgesGlowBuf = createArchedBridgesLanternGlowBuffer();
const _bridgesEmissiveColor = new THREE.Color('#f59e0b');
const _skyBridgeGlowBuf = createSkyBridgeGlowBuffer();
const _skyBridgeSpanBuf = createSkyBridgeSpanTransformBuffer();
const _skyBridgeEmissiveColor = new THREE.Color('#22d3ee');
const _skyBridgeTintColor = new THREE.Color('#e2e8f0');
const _waterParticlesVisualBuf = createWaterFeatureVisualParamsBuffer();

function createColoredPart(
  source: THREE.BufferGeometry,
  hexColor: string,
  posX: number,
  posY: number,
  posZ: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
): THREE.BufferGeometry {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone();
  source.dispose();

  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  _tmpEuler.set(rotX, rotY, rotZ);
  _tmpQuat.setFromEuler(_tmpEuler);
  _tmpPos.set(posX, posY, posZ);
  _tmpScale.set(scaleX, scaleY, scaleZ);
  _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
  nonIndexed.applyMatrix4(_tmpMat4);
  nonIndexed.computeVertexNormals();

  const posAttr = nonIndexed.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color(hexColor);
  for (let i = 0; i < posAttr.count; i += 1) {
    const idx = i * 3;
    colors[idx] = col.r;
    colors[idx + 1] = col.g;
    colors[idx + 2] = col.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function buildMergedIslandGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Inverted stratified rocky cone underside (Primary Silhouette)
  parts.push(
    createColoredPart(
      new THREE.ConeGeometry(14.5, 22, 9, 1),
      '#475569',
      0,
      -12.5,
      0,
      Math.PI,
      0.2,
      0,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.ConeGeometry(16.8, 7.5, 10, 1),
      '#64748b',
      0,
      -3.4,
      0,
      Math.PI,
      0.55,
      0,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.ConeGeometry(7.2, 11, 7, 1),
      '#334155',
      0,
      -21.5,
      0,
      Math.PI,
      0.85,
      0,
    ),
  );

  // 2. Underside turquoise-gold crystal keel veins (Accent silhouette)
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const isGold = i % 2 === 1;
    parts.push(
      createColoredPart(
        new THREE.OctahedronGeometry(1.55, 0),
        isGold ? '#f59e0b' : '#06b6d4',
        Math.cos(ang) * 9.8,
        -6.8 - (i % 3) * 1.4,
        Math.sin(ang) * 9.8,
        0.25,
        ang,
        0.35,
        0.65,
        2.9,
        0.65,
      ),
    );
  }
  // Central bottom anchor crystal spike
  parts.push(
    createColoredPart(
      new THREE.OctahedronGeometry(2.6, 0),
      '#22d3ee',
      0,
      -25.5,
      0,
      0,
      0.4,
      0,
      0.75,
      2.2,
      0.75,
    ),
  );

  // 3. Emerald meadow plateau & beveled marble rim
  parts.push(
    createColoredPart(
      new THREE.CylinderGeometry(16.4, 15.6, 1.5, 12),
      '#15803d',
      0,
      0.5,
      0,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.CylinderGeometry(14.8, 15.3, 0.9, 12),
      '#22c55e',
      0,
      1.35,
      0,
    ),
  );
  // Central marble courtyard plinth (offset > 0.02 to prevent Z-fighting)
  parts.push(
    createColoredPart(
      new THREE.CylinderGeometry(9.6, 10.6, 1.05, 8),
      '#e2e8f0',
      0,
      2.1,
      0,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.CylinderGeometry(6.8, 7.6, 0.85, 8),
      '#f8fafc',
      0,
      2.85,
      0,
    ),
  );
  // Turquoise inlay channel ring around central plinth
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(8.1, 0.34, 6, 20),
      '#0891b2',
      0,
      2.66,
      0,
      Math.PI / 2,
      0,
      0,
    ),
  );

  // 4. Central Aether Anchor Citadel Spire & 4 flying buttress towers
  parts.push(
    createColoredPart(
      new THREE.CylinderGeometry(2.35, 3.35, 9.2, 8),
      '#f1f5f9',
      0,
      7.4,
      0,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.CylinderGeometry(1.55, 2.25, 6.2, 8),
      '#0e7490',
      0,
      13.6,
      0,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.ConeGeometry(2.55, 4.6, 8),
      '#f59e0b',
      0,
      18.3,
      0,
    ),
  );
  // Golden collar rings on the central tower
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(2.62, 0.24, 6, 16),
      '#fbbf24',
      0,
      10.8,
      0,
      Math.PI / 2,
      0,
      0,
    ),
  );

  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const bx = Math.cos(ang) * 5.8;
    const bz = Math.sin(ang) * 5.8;
    parts.push(
      createColoredPart(
        new THREE.CylinderGeometry(0.65, 1.05, 6.4, 6),
        '#cbd5e1',
        bx,
        5.5,
        bz,
      ),
    );
    parts.push(
      createColoredPart(
        new THREE.ConeGeometry(0.92, 1.9, 6),
        '#0891b2',
        bx,
        9.55,
        bz,
      ),
    );
    // Connecting stone arch strut
    parts.push(
      createColoredPart(
        new THREE.BoxGeometry(0.75, 0.72, 3.8),
        '#e2e8f0',
        Math.cos(ang) * 3.8,
        6.9,
        Math.sin(ang) * 3.8,
        0,
        -ang + Math.PI / 2,
        0,
      ),
    );
  }

  // Stylized low-poly cypress trees framing the marble plaza
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const tx = Math.cos(ang) * 12.2;
    const tz = Math.sin(ang) * 12.2;
    parts.push(
      createColoredPart(
        new THREE.CylinderGeometry(0.24, 0.34, 1.8, 5),
        '#78350f',
        tx,
        2.5,
        tz,
      ),
    );
    parts.push(
      createColoredPart(
        new THREE.ConeGeometry(1.15, 4.4, 6),
        i % 2 === 0 ? '#166534' : '#14532d',
        tx,
        5.2,
        tz,
      ),
    );
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIslandCitadel3D static geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite low-poly satellite mini-islet prototype (rendered via a single InstancedMesh
 * -> strictly +1 Draw Call total when Phase 132 is constructed, 0 Draw Calls beforehand).
 */
function buildSatelliteIsletPrototypeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Inverted stratified rocky underside cone
  parts.push(
    createColoredPart(new THREE.ConeGeometry(3.1, 4.9, 7, 1), '#475569', 0, -2.6, 0, Math.PI, 0.25, 0),
  );
  // 2. Upper rocky cliff collar
  parts.push(
    createColoredPart(new THREE.ConeGeometry(3.7, 1.8, 8, 1), '#64748b', 0, -0.75, 0, Math.PI, 0.6, 0),
  );
  // 3. Bottom anchor crystal spike
  parts.push(
    createColoredPart(
      new THREE.OctahedronGeometry(0.65, 0),
      '#22d3ee',
      0,
      -5.45,
      0,
      0,
      0.3,
      0,
      0.7,
      1.9,
      0.7,
    ),
  );
  // 4. Emerald grass plateau
  parts.push(
    createColoredPart(new THREE.CylinderGeometry(3.55, 3.3, 0.55, 8), '#22c55e', 0, 0.28, 0),
  );
  // 5. Carved marble plinth base
  parts.push(
    createColoredPart(new THREE.CylinderGeometry(1.75, 2.05, 0.42, 6), '#e2e8f0', 0, 0.72, 0),
  );
  // 6. Tilted solar panel collector wing & golden bracket
  parts.push(
    createColoredPart(new THREE.BoxGeometry(2.15, 0.14, 1.25), '#0284c7', 1.35, 1.55, -0.25, 0.35, -0.2, 0.22),
  );
  parts.push(
    createColoredPart(new THREE.BoxGeometry(0.28, 0.9, 0.28), '#f59e0b', 1.2, 0.95, -0.25),
  );
  // 7. Miniature carved statue obelisk spire
  parts.push(
    createColoredPart(new THREE.CylinderGeometry(0.32, 0.52, 2.1, 6), '#f8fafc', -0.65, 1.85, 0.15),
  );
  parts.push(
    createColoredPart(new THREE.OctahedronGeometry(0.42, 0), '#fbbf24', -0.65, 3.25, 0.15),
  );
  // 8. Low-poly cypress accent
  parts.push(
    createColoredPart(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 5), '#78350f', -1.85, 0.95, -1.1),
  );
  parts.push(
    createColoredPart(new THREE.ConeGeometry(0.68, 2.3, 6), '#166534', -1.85, 2.25, -1.1),
  );

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland satellite islet geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite low-poly warm daylight heliostat & sun-prism canopy (single merged mesh ->
 * strictly +1 Draw Call total when Phase 133 is constructed, 0 Draw Calls beforehand).
 */
function buildDaylightCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Primary golden sun-prism crown ring orbiting above the central spire
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(6.8, 0.36, 6, 24),
      '#fde68a',
      0,
      19.2,
      0,
      Math.PI / 2,
      0,
      0,
    ),
  );
  // 2. Diagonal warm heliostat collar framing the sky fill bounce
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(9.2, 0.24, 5, 24),
      '#7dd3fc',
      0,
      16.8,
      0,
      Math.PI / 2 + 0.16,
      0.3,
      0,
    ),
  );
  // 3. Central radiant solar capstone octahedron
  parts.push(
    createColoredPart(
      new THREE.OctahedronGeometry(1.55, 0),
      '#fffbeb',
      0,
      22.2,
      0,
      0,
      0.4,
      0,
      0.95,
      1.35,
      0.95,
    ),
  );
  // 4. Four angled heliostat reflector wings & warm bronze struts
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2;
    const armX = Math.cos(ang) * 7.8;
    const armZ = Math.sin(ang) * 7.8;
    parts.push(
      createColoredPart(
        new THREE.BoxGeometry(0.32, 0.28, 3.6),
        '#b45309',
        Math.cos(ang) * 5.2,
        17.6,
        Math.sin(ang) * 5.2,
        0.18,
        -ang + Math.PI / 2,
        0,
      ),
    );
    parts.push(
      createColoredPart(
        new THREE.BoxGeometry(2.8, 0.18, 1.8),
        '#fef3c7',
        armX,
        18.2,
        armZ,
        0.48,
        -ang,
        0.12,
      ),
    );
    // Warm earth-bounce mirror shard hovering above outer plaza
    parts.push(
      createColoredPart(
        new THREE.OctahedronGeometry(0.75, 0),
        '#fbbf24',
        Math.cos(ang + Math.PI / 4) * 11.4,
        11.2,
        Math.sin(ang + Math.PI / 4) * 11.4,
        0,
        ang,
        0,
        0.75,
        1.45,
        0.75,
      ),
    );
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland Phase 133 daylight canopy geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite soft multi-puff low-poly stylized cloud cluster prototype (single InstancedMesh ->
 * strictly +1 Draw Call total when Phase 134 is constructed, 0 Draw Calls beforehand).
 */
function buildStylizedCloudPrototypeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Central high puff
  parts.push(
    createColoredPart(
      new THREE.IcosahedronGeometry(3.4, 1),
      '#ffffff',
      0,
      0.75,
      0,
      0,
      0.2,
      0,
      1.35,
      0.72,
      1.05,
    ),
  );
  // Left warm-lit flank puff
  parts.push(
    createColoredPart(
      new THREE.IcosahedronGeometry(2.6, 0),
      '#f1f5f9',
      -3.4,
      0.1,
      0.5,
      0.1,
      0.6,
      0,
      1.2,
      0.68,
      0.95,
    ),
  );
  // Right flank puff
  parts.push(
    createColoredPart(
      new THREE.IcosahedronGeometry(2.45, 0),
      '#f8fafc',
      3.55,
      0.15,
      -0.35,
      0,
      1.1,
      0.12,
      1.18,
      0.65,
      0.9,
    ),
  );
  // Soft cool underside skirt puffs for crisp low-poly sky-horizon contrast
  parts.push(
    createColoredPart(
      new THREE.IcosahedronGeometry(2.3, 0),
      '#dbeafe',
      -1.35,
      -0.65,
      -1.35,
      0,
      0.4,
      0,
      1.55,
      0.42,
      1.1,
    ),
  );
  parts.push(
    createColoredPart(
      new THREE.IcosahedronGeometry(2.1, 0),
      '#e0f2fe',
      1.6,
      -0.6,
      1.25,
      0,
      0.8,
      0,
      1.45,
      0.4,
      1.0,
    ),
  );

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland Phase 134 stylized cloud geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite low-poly orbital camera tracker beacon prototype (single InstancedMesh ->
 * strictly +1 Draw Call total when Phase 135 is constructed, 0 Draw Calls beforehand).
 */
function buildOrbitalBeaconPrototypeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Brushed titanium & brass gimbal frame collar
  parts.push(
    createColoredPart(new THREE.TorusGeometry(0.92, 0.14, 6, 12), '#fbbf24', 0, 0, 0, 0, 0, 0),
  );
  // 2. Central armored optical housing pod
  parts.push(
    createColoredPart(new THREE.CylinderGeometry(0.46, 0.56, 1.05, 6), '#334155', 0, 0, -0.08, Math.PI / 2, 0, 0),
  );
  // 3. Forward sapphire optical lens nose facing inward toward the citadel
  parts.push(
    createColoredPart(new THREE.ConeGeometry(0.44, 0.65, 6), '#38bdf8', 0, 0, -0.82, -Math.PI / 2, 0, 0),
  );
  // 4. Rear stabilizer dorsal fin
  parts.push(
    createColoredPart(new THREE.BoxGeometry(0.14, 0.85, 0.68), '#e2e8f0', 0, 0.52, 0.34, 0.25, 0, 0),
  );
  // 5. Top glowing calibration aperture crystal
  parts.push(
    createColoredPart(new THREE.OctahedronGeometry(0.32, 0), '#a5f3fc', 0, 1.08, 0, 0, 0.4, 0, 0.85, 1.35, 0.85),
  );

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland Phase 135 orbital beacon geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite low-poly carved-stone central turquoise ring canal geometry (single merged mesh ->
 * strictly +1 Draw Call total when Phase 136 is constructed, 0 Draw Calls beforehand).
 */
function buildCentralCanalGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseR = CENTRAL_CANAL_BASE_RADIUS_METERS;

  // 1. Sunken dark-teal masonry basin floor ring (y = 1.88, cleanly above emerald plateau y = 1.80)
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(baseR, 0.86, 4, 24),
      '#0e7490',
      0,
      1.88,
      0,
      Math.PI / 2,
      0,
      0,
      1,
      1,
      0.08,
    ),
  );
  // 2. Turquoise canal water ring ribbon floating inside the carved stone trough
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(baseR, 0.72, 6, 24),
      '#06b6d4',
      0,
      2.02,
      0,
      Math.PI / 2,
      0,
      0,
      1,
      1,
      0.16,
    ),
  );
  // 3. Outer carved limestone retaining kerb ring
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(baseR + 0.84, 0.22, 5, 24),
      '#cbd5e1',
      0,
      2.04,
      0,
      Math.PI / 2,
      0,
      0,
    ),
  );
  // 4. Inner carved marble retaining kerb ring meeting the central courtyard edge
  parts.push(
    createColoredPart(
      new THREE.TorusGeometry(baseR - 0.82, 0.2, 5, 24),
      '#e2e8f0',
      0,
      2.12,
      0,
      Math.PI / 2,
      0,
      0,
    ),
  );

  // 5. Twelve carved coping capstones around the outer canal rim
  for (let i = 0; i < CENTRAL_CANAL_COPING_SEGMENT_COUNT; i += 1) {
    const ang = (i / CENTRAL_CANAL_COPING_SEGMENT_COUNT) * Math.PI * 2 + 0.13;
    const cx = Math.cos(ang) * (baseR + 0.86);
    const cz = Math.sin(ang) * (baseR + 0.86);
    parts.push(
      createColoredPart(
        new THREE.BoxGeometry(0.62, 0.28, 1.45),
        i % 2 === 0 ? '#f1f5f9' : '#cbd5e1',
        cx,
        2.18,
        cz,
        0,
        -ang,
        0,
      ),
    );
  }

  // 6. Four cardinal bronze sluice-notch pillars & turquoise water crest jewels
  for (let i = 0; i < CENTRAL_CANAL_SLUICE_GATE_COUNT; i += 1) {
    const ang = (i / CENTRAL_CANAL_SLUICE_GATE_COUNT) * Math.PI * 2;
    const gx = Math.cos(ang) * (baseR + 0.88);
    const gz = Math.sin(ang) * (baseR + 0.88);
    parts.push(
      createColoredPart(
        new THREE.CylinderGeometry(0.28, 0.36, 0.92, 6),
        '#d97706',
        gx,
        2.32,
        gz,
      ),
    );
    parts.push(
      createColoredPart(
        new THREE.OctahedronGeometry(0.24, 0),
        '#67e8f9',
        gx,
        2.94,
        gz,
        0,
        ang,
        0,
        0.9,
        1.25,
        0.9,
      ),
    );
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland Phase 136 central canal geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite low-poly arched canal bridges geometry (4 main + 4 secondary bridges with
 * arched stone decks, stepped entry stairs on both rims, carved stone parapets, and
 * lantern finials). Merged into a single BufferGeometry -> strictly +1 Draw Call ONLY
 * when Phase 138 is constructed, 0 Draw Calls beforehand.
 *
 * Placement avoids intersecting the 4 cardinal bronze sluice pillars (at k * PI/2):
 * - 4 main arched bridges sit at k * PI/2 + PI/4
 * - 4 secondary arched footbridges sit at k * PI/2 + PI/8
 */
function buildArchedCanalBridgesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseR = ARCHED_BRIDGES_SPAN_RADIUS_METERS;
  const deckBaseY = ARCHED_BRIDGES_DECK_BASE_Y;
  const mainArchH = ARCHED_BRIDGES_ARCH_HEIGHT_METERS;

  const appendSingleArchedBridge = (
    angle: number,
    width: number,
    spanLen: number,
    archHeight: number,
    isMain: boolean,
  ) => {
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const tanX = -sinA;
    const tanZ = cosA;
    const yaw = -angle + Math.PI / 2;
    const halfSpan = spanLen * 0.5;
    const segCount = isMain ? 5 : 3;

    // 1. Arched stone deck segments & low underside arch voussoirs
    for (let s = 0; s < segCount; s += 1) {
      const u0 = s / segCount;
      const u1 = (s + 1) / segCount;
      const um = (u0 + u1) * 0.5;
      const rOff = (um - 0.5) * spanLen;
      const arc = Math.sin(um * Math.PI);
      const yDeck = deckBaseY + arc * archHeight;
      const segLen = (spanLen / segCount) * 1.12;
      const slope = Math.cos(um * Math.PI) * (archHeight * Math.PI) / spanLen;
      const pitch = Math.atan(slope);

      const px = cosA * (baseR + rOff);
      const pz = sinA * (baseR + rOff);
      parts.push(
        createColoredPart(
          new THREE.BoxGeometry(width, 0.22, segLen),
          isMain ? (s % 2 === 0 ? '#f1f5f9' : '#e2e8f0') : '#cbd5e1',
          px,
          yDeck,
          pz,
          -pitch,
          yaw,
          0,
        ),
      );
      // Warm sandstone underside arch rib
      parts.push(
        createColoredPart(
          new THREE.BoxGeometry(width * 0.86, 0.16, segLen * 0.96),
          isMain ? '#94a3b8' : '#64748b',
          px,
          yDeck - 0.16,
          pz,
          -pitch,
          yaw,
          0,
        ),
      );

      // Left & right carved stone parapet balustrades
      const railHalfW = width * 0.5 - 0.1;
      for (const side of [-1, 1] as const) {
        parts.push(
          createColoredPart(
            new THREE.BoxGeometry(0.18, isMain ? 0.44 : 0.34, segLen * 0.95),
            isMain ? '#cbd5e1' : '#94a3b8',
            px + tanX * side * railHalfW,
            yDeck + (isMain ? 0.3 : 0.25),
            pz + tanZ * side * railHalfW,
            -pitch,
            yaw,
            0,
          ),
        );
      }
    }

    // 2. Inner & outer stepped entry stairs grounding the bridge to courtyard & outer ring
    for (const endDir of [-1, 1] as const) {
      for (let st = 0; st < 2; st += 1) {
        const rStep = baseR + endDir * (halfSpan + 0.28 + st * 0.32);
        const yStep = deckBaseY - 0.08 - st * 0.1;
        parts.push(
          createColoredPart(
            new THREE.BoxGeometry(width * (1.06 + st * 0.08), 0.16, 0.34),
            st === 0 ? '#e2e8f0' : '#cbd5e1',
            cosA * rStep,
            yStep,
            sinA * rStep,
            0,
            yaw,
            0,
          ),
        );
      }

      // 3. Stone entrance newel posts & luminous finials (main bridges get full golden lanterns)
      const rPost = baseR + endDir * (halfSpan + 0.1);
      const railHalfW = width * 0.5 - 0.1;
      for (const side of [-1, 1] as const) {
        const lx = cosA * rPost + tanX * side * railHalfW;
        const lz = sinA * rPost + tanZ * side * railHalfW;
        parts.push(
          createColoredPart(
            new THREE.BoxGeometry(0.28, isMain ? 0.92 : 0.62, 0.28),
            '#e2e8f0',
            lx,
            deckBaseY + (isMain ? 0.44 : 0.3),
            lz,
            0,
            yaw,
            0,
          ),
        );
        if (isMain) {
          parts.push(
            createColoredPart(
              new THREE.OctahedronGeometry(0.2, 0),
              '#fbbf24',
              lx,
              deckBaseY + 1.04,
              lz,
              0,
              angle,
              0,
              0.9,
              1.15,
              0.9,
            ),
          );
        }
      }
    }
  };

  // 4 main arched bridges centered between the bronze sluice gates
  for (let i = 0; i < ARCHED_BRIDGES_MAIN_COUNT; i += 1) {
    const ang = (i / ARCHED_BRIDGES_MAIN_COUNT) * Math.PI * 2 + Math.PI / 4;
    appendSingleArchedBridge(ang, 1.55, 2.55, mainArchH, true);
  }

  // 4 secondary arched footbridges gracefully staggered around the canal
  for (let i = 0; i < ARCHED_BRIDGES_SECONDARY_COUNT; i += 1) {
    const ang = (i / ARCHED_BRIDGES_SECONDARY_COUNT) * Math.PI * 2 + Math.PI / 8;
    appendSingleArchedBridge(ang, 0.92, 2.3, mainArchH * 0.62, false);
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland Phase 138 arched canal bridges geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Composite unit-length (z in [-0.5, 0.5]) suspended luminous stone sky bridge prototype
 * with turquoise railings & end pylons. Rendered via a single InstancedMesh ->
 * strictly +1 Draw Call ONLY when Phase 139 is constructed, 0 Draw Calls beforehand.
 */
function buildSkyBridgeConnectorPrototypeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Stone causeway deck slab (unit Z span)
  parts.push(
    createColoredPart(new THREE.BoxGeometry(1.18, 0.16, 1.0), '#e2e8f0', 0, 0, 0),
  );
  // 2. Underside structural keel beam
  parts.push(
    createColoredPart(new THREE.BoxGeometry(0.68, 0.14, 0.96), '#0e7490', 0, -0.14, 0),
  );
  // 3. Left & right luminous turquoise railing beams
  for (const side of [-1, 1] as const) {
    parts.push(
      createColoredPart(
        new THREE.BoxGeometry(0.11, 0.12, 0.98),
        '#2dd4bf',
        side * 0.56,
        0.38,
        0,
      ),
    );
    parts.push(
      createColoredPart(
        new THREE.BoxGeometry(0.08, 0.08, 0.96),
        '#22d3ee',
        side * 0.56,
        0.18,
        0,
      ),
    );
    // Side stanchion posts along the span
    for (const pz of [-0.36, 0, 0.36] as const) {
      parts.push(
        createColoredPart(
          new THREE.BoxGeometry(0.1, 0.42, 0.03),
          '#cbd5e1',
          side * 0.56,
          0.22,
          pz,
        ),
      );
    }
  }
  // 4. End anchor stone pylons & luminous finials
  for (const endZ of [-0.47, 0.47] as const) {
    for (const side of [-1, 1] as const) {
      parts.push(
        createColoredPart(
          new THREE.BoxGeometry(0.18, 0.62, 0.06),
          '#f1f5f9',
          side * 0.56,
          0.28,
          endZ,
        ),
      );
    }
  }
  // 5. Center luminous turquoise keystone strip
  parts.push(
    createColoredPart(new THREE.BoxGeometry(0.24, 0.04, 0.94), '#67e8f9', 0, 0.09, 0),
  );

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge SkyIsland Phase 139 sky bridge connector geometry.');
  }
  merged.computeBoundingSphere();
  return merged;
}

export const SkyIslandCitadel3D: React.FC<SkyIslandCitadel3DProps> = ({
  worldX,
  worldZ,
  baseGroundY,
  snapshot,
  satelliteSnapshot = null,
  daylightSnapshot = null,
  cloudsSnapshot = null,
  orbitalCameraSnapshot = null,
  centralCanalSnapshot = null,
  stylizedWaterSnapshot = null,
  archedBridgesSnapshot = null,
  skyBridgesSnapshot = null,
  waterParticlesSnapshot = null,
  prefersReducedMotion = false,
  nightIntensity = 0,
  graphicsQuality = 'high',
  thermalPresetId = 'high_quality',
  saveId,
  onSelectSkyIsland,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const instancedRef = useRef<THREE.InstancedMesh | null>(null);
  const satelliteInstancedRef = useRef<THREE.InstancedMesh | null>(null);
  const daylightCanopyRef = useRef<THREE.Mesh | null>(null);
  const cloudsInstancedRef = useRef<THREE.InstancedMesh | null>(null);
  const orbitalBeaconsRef = useRef<THREE.InstancedMesh | null>(null);
  const centralCanalMeshRef = useRef<THREE.Mesh | null>(null);
  const stylizedWaterMeshRef = useRef<THREE.Mesh | null>(null);
  const archedBridgesMeshRef = useRef<THREE.Mesh | null>(null);
  const skyBridgeConnectorsRef = useRef<THREE.InstancedMesh | null>(null);
  const waterParticlesRef = useRef<THREE.Points | null>(null);
  const bobOffsetRef = useRef(0);
  const heightRef = useRef(snapshot.hoverHeightMeters);
  const hasSatellites = Boolean(satelliteSnapshot?.isConstructed);
  const hasDaylight = Boolean(hasSatellites && daylightSnapshot?.isConstructed);
  const hasClouds = Boolean(hasDaylight && cloudsSnapshot?.isConstructed);
  const hasOrbitalCamera = Boolean(hasClouds && orbitalCameraSnapshot?.isConstructed);
  const hasCentralCanal = Boolean(hasOrbitalCamera && centralCanalSnapshot?.isConstructed);
  const hasWaterShader = Boolean(hasCentralCanal && stylizedWaterSnapshot?.isConstructed);
  const hasArchedBridges = Boolean(hasWaterShader && archedBridgesSnapshot?.isConstructed);
  const hasSkyBridges = Boolean(hasArchedBridges && skyBridgesSnapshot?.isConstructed);
  const hasWaterParticles = Boolean(hasSkyBridges && waterParticlesSnapshot?.isConstructed);

  const isLowQuality = thermalPresetId === 'ultra_cool';
  const isMediumQuality = !isLowQuality && graphicsQuality === 'medium';

  // Instance layout counts: 2 concentric luminous crystal rings + orbiting floating rocks/crystals
  const layoutSpec = useMemo(() => {
    const innerRingCount = isLowQuality ? 10 : isMediumQuality ? 14 : 18;
    const outerRingCount = isLowQuality ? 14 : isMediumQuality ? 18 : 24;
    const satelliteCount = isLowQuality ? 8 : isMediumQuality ? 12 : 18;
    const satelliteIsletCount = hasSatellites
      ? getSatelliteIsletCountForQuality(graphicsQuality, thermalPresetId)
      : 0;
    const cloudCount = hasClouds
      ? getStylizedCloudCountForQuality(graphicsQuality, thermalPresetId)
      : 0;
    const orbitalBeaconCount = hasOrbitalCamera
      ? getOrbitalBeaconCountForQuality(graphicsQuality, thermalPresetId)
      : 0;
    const waterParticleCount = hasWaterParticles
      ? getWaterFeatureParticleCountForQuality(graphicsQuality, thermalPresetId)
      : 0;
    return {
      innerRingCount,
      outerRingCount,
      satelliteCount,
      satelliteIsletCount,
      cloudCount,
      orbitalBeaconCount,
      waterParticleCount,
      totalCount: innerRingCount + outerRingCount + satelliteCount,
    };
  }, [
    graphicsQuality,
    hasClouds,
    hasOrbitalCamera,
    hasSatellites,
    hasWaterParticles,
    isLowQuality,
    isMediumQuality,
    thermalPresetId,
  ]);

  // Deterministic static resources (disposed cleanly on unmount)
  const resources = useMemo(() => {
    const islandGeo = buildMergedIslandGeometry();
    const islandMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.14,
      flatShading: true,
    });

    const instanceGeo = new THREE.OctahedronGeometry(1, 0);
    // Calibrated emissive crystal/shard material coordinated with Emissive Bloom Lv.5
    const instanceMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#0891b2',
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.48,
      flatShading: true,
      toneMapped: false,
    });

    return { islandGeo, islandMat, instanceGeo, instanceMat };
  }, []);

  // Phase 132: allocated lazily ONLY when satellite islets are actually constructed (+1 Draw Call max)
  const satelliteResources = useMemo(() => {
    if (!hasSatellites) return null;
    const isletGeo = buildSatelliteIsletPrototypeGeometry();
    const isletMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.22,
      flatShading: true,
    });
    return { isletGeo, isletMat };
  }, [hasSatellites]);

  // Phase 133: allocated lazily ONLY when warm daylight heliostat canopy is constructed (+1 Draw Call max)
  const daylightResources = useMemo(() => {
    if (!hasDaylight) return null;
    const canopyGeo = buildDaylightCanopyGeometry();
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: '#fde68a',
      emissiveIntensity: 0.48,
      roughness: 0.26,
      metalness: 0.62,
      flatShading: true,
      toneMapped: false,
    });
    return { canopyGeo, canopyMat };
  }, [hasDaylight]);

  // Phase 134: allocated lazily ONLY when stylized horizon clouds are constructed (+1 Draw Call max)
  const cloudsResources = useMemo(() => {
    if (!hasClouds) return null;
    const cloudGeo = buildStylizedCloudPrototypeGeometry();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: '#e0f2fe',
      emissiveIntensity: 0.24,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
      transparent: true,
      opacity: 0.9,
    });
    return { cloudGeo, cloudMat };
  }, [hasClouds]);

  // Phase 135: allocated lazily ONLY when smart orbital camera is constructed (+1 Draw Call max)
  const orbitalBeaconResources = useMemo(() => {
    if (!hasOrbitalCamera) return null;
    const beaconGeo = buildOrbitalBeaconPrototypeGeometry();
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: '#22d3ee',
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.68,
      flatShading: true,
      toneMapped: false,
    });
    return { beaconGeo, beaconMat };
  }, [hasOrbitalCamera]);

  // Phase 136: allocated lazily ONLY when central turquoise ring canal is constructed (+1 Draw Call max)
  const centralCanalResources = useMemo(() => {
    if (!hasCentralCanal) return null;
    const canalGeo = buildCentralCanalGeometry();
    const canalMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: '#22d3ee',
      emissiveIntensity: 0.24,
      roughness: 0.36,
      metalness: 0.24,
      flatShading: true,
    });
    return { canalGeo, canalMat };
  }, [hasCentralCanal]);

  // Phase 137: allocated lazily ONLY when stylized water shader is constructed (+1 Draw Call max)
  const stylizedWaterResources = useMemo(() => {
    if (!hasWaterShader) return null;
    const radialSegments = isLowQuality ? 28 : isMediumQuality ? 36 : 48;
    const waterGeo = new THREE.RingGeometry(
      STYLIZED_WATER_RING_INNER_RADIUS,
      STYLIZED_WATER_RING_OUTER_RADIUS,
      radialSegments,
      2,
    );
    waterGeo.computeBoundingSphere();
    const def = STYLIZED_WATER_MODE_PRESETS.turquoise_foam_flow;
    const waterMat = new THREE.ShaderMaterial({
      vertexShader: STYLIZED_WATER_VERTEX_SHADER,
      fragmentShader: STYLIZED_WATER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uWaveAmp: { value: def.waveAmplitude },
        uWaveFreq: { value: def.waveFrequency },
        uInnerRadius: { value: STYLIZED_WATER_RING_INNER_RADIUS },
        uOuterRadius: { value: STYLIZED_WATER_RING_OUTER_RADIUS },
        uShallowColor: { value: new THREE.Color(def.shallowHex) },
        uDeepColor: { value: new THREE.Color(def.deepHex) },
        uFoamColor: { value: new THREE.Color(def.foamHex) },
        uFoamWidth: { value: def.foamWidth },
        uDepthContrast: { value: def.depthContrast },
        uClarity: { value: 1 },
        uNight: { value: 0 },
      },
    });
    return { waterGeo, waterMat };
  }, [hasWaterShader, isLowQuality, isMediumQuality]);

  // Phase 138: allocated lazily ONLY when arched canal bridges are constructed (+1 Draw Call max)
  const archedBridgesResources = useMemo(() => {
    if (!hasArchedBridges) return null;
    const bridgesGeo = buildArchedCanalBridgesGeometry();
    const bridgesMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: ARCHED_BRIDGES_MODE_PRESETS.grand_trade_span.lanternEmissiveHex,
      emissiveIntensity: 0.24,
      roughness: 0.56,
      metalness: 0.16,
      flatShading: true,
    });
    return { bridgesGeo, bridgesMat };
  }, [hasArchedBridges]);

  // Phase 139: allocated lazily ONLY when suspended sky bridge connectors are constructed (+1 Draw Call max)
  const skyBridgeResources = useMemo(() => {
    if (!hasSkyBridges) return null;
    const bridgeGeo = buildSkyBridgeConnectorPrototypeGeometry();
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      emissive: SKY_BRIDGE_CONNECTORS_MODE_PRESETS.luminous_trade_causeway.railGlowHex,
      emissiveIntensity: 0.36,
      roughness: 0.38,
      metalness: 0.34,
      flatShading: true,
      toneMapped: false,
    });
    return { bridgeGeo, bridgeMat };
  }, [hasSkyBridges]);

  // Phase 140: allocated lazily ONLY when decorative fountains & waterfalls are constructed (+1 Draw Call max)
  const waterParticleResources = useMemo(() => {
    if (!hasWaterParticles || layoutSpec.waterParticleCount <= 0) return null;
    const count = layoutSpec.waterParticleCount;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const particlesGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    particlesGeo.setAttribute('position', posAttr);
    particlesGeo.setAttribute('color', colAttr);
    fillWaterFeatureParticlesInto(
      positions,
      colors,
      count,
      'central_plaza_fountains',
      100,
      0,
      true,
    );
    particlesGeo.computeBoundingSphere();
    const particlesMat = new THREE.PointsMaterial({
      size: 0.62,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    return { particlesGeo, particlesMat, positions, colors, posAttr, colAttr };
  }, [hasWaterParticles, layoutSpec.waterParticleCount]);

  useEffect(() => {
    return () => {
      resources.islandGeo.dispose();
      resources.islandMat.dispose();
      resources.instanceGeo.dispose();
      resources.instanceMat.dispose();
    };
  }, [resources]);

  useEffect(() => {
    if (!satelliteResources) return undefined;
    return () => {
      satelliteResources.isletGeo.dispose();
      satelliteResources.isletMat.dispose();
    };
  }, [satelliteResources]);

  useEffect(() => {
    if (!daylightResources) return undefined;
    return () => {
      daylightResources.canopyGeo.dispose();
      daylightResources.canopyMat.dispose();
    };
  }, [daylightResources]);

  useEffect(() => {
    if (!cloudsResources) return undefined;
    return () => {
      cloudsResources.cloudGeo.dispose();
      cloudsResources.cloudMat.dispose();
    };
  }, [cloudsResources]);

  useEffect(() => {
    if (!orbitalBeaconResources) return undefined;
    return () => {
      orbitalBeaconResources.beaconGeo.dispose();
      orbitalBeaconResources.beaconMat.dispose();
    };
  }, [orbitalBeaconResources]);

  useEffect(() => {
    if (!centralCanalResources) return undefined;
    return () => {
      centralCanalResources.canalGeo.dispose();
      centralCanalResources.canalMat.dispose();
    };
  }, [centralCanalResources]);

  useEffect(() => {
    if (!stylizedWaterResources) return undefined;
    return () => {
      stylizedWaterResources.waterGeo.dispose();
      stylizedWaterResources.waterMat.dispose();
    };
  }, [stylizedWaterResources]);

  useEffect(() => {
    if (!archedBridgesResources) return undefined;
    return () => {
      archedBridgesResources.bridgesGeo.dispose();
      archedBridgesResources.bridgesMat.dispose();
    };
  }, [archedBridgesResources]);

  useEffect(() => {
    if (!skyBridgeResources) return undefined;
    return () => {
      skyBridgeResources.bridgeGeo.dispose();
      skyBridgeResources.bridgeMat.dispose();
    };
  }, [skyBridgeResources]);

  useEffect(() => {
    if (!waterParticleResources) return undefined;
    return () => {
      waterParticleResources.particlesGeo.dispose();
      waterParticleResources.particlesMat.dispose();
    };
  }, [waterParticleResources]);

  // Sync Phase 140 fixed-memory water particle pool with mode, nozzle clarity %, and nightIntensity (0 alloc)
  useEffect(() => {
    if (!waterParticleResources || !hasWaterParticles || !waterParticlesSnapshot) return;
    computeWaterFeatureVisualParamsInto(
      _waterParticlesVisualBuf,
      waterParticlesSnapshot.particlesMode,
      waterParticlesSnapshot.nozzleClarityPercent,
      nightIntensity,
      0,
      true,
    );
    waterParticleResources.particlesMat.size = _waterParticlesVisualBuf.particleSize;
    waterParticleResources.particlesMat.opacity = _waterParticlesVisualBuf.opacity;
    fillWaterFeatureParticlesInto(
      waterParticleResources.positions,
      waterParticleResources.colors,
      layoutSpec.waterParticleCount,
      waterParticlesSnapshot.particlesMode,
      waterParticlesSnapshot.nozzleClarityPercent,
      0,
      true,
    );
    waterParticleResources.posAttr.needsUpdate = true;
    waterParticleResources.colAttr.needsUpdate = true;
    waterParticleResources.particlesGeo.computeBoundingSphere();
  }, [
    hasWaterParticles,
    layoutSpec.waterParticleCount,
    nightIntensity,
    waterParticleResources,
    waterParticlesSnapshot,
  ]);

  // Sync Phase 139 sky bridge connectors glow & initial span matrices (0 alloc)
  useEffect(() => {
    const bridgeMesh = skyBridgeConnectorsRef.current;
    if (
      !bridgeMesh ||
      !skyBridgeResources ||
      !hasSkyBridges ||
      !skyBridgesSnapshot ||
      layoutSpec.satelliteIsletCount <= 0
    ) {
      return;
    }
    computeSkyBridgeGlowInto(
      _skyBridgeGlowBuf,
      skyBridgesSnapshot.skyBridgesMode,
      skyBridgesSnapshot.cableTensionPercent,
      nightIntensity,
      0,
      true,
    );
    _skyBridgeEmissiveColor.set(_skyBridgeGlowBuf.railGlowHex);
    _skyBridgeTintColor.set(_skyBridgeGlowBuf.stoneTrimHex);
    skyBridgeResources.bridgeMat.emissive.copy(_skyBridgeEmissiveColor);
    skyBridgeResources.bridgeMat.emissiveIntensity = _skyBridgeGlowBuf.emissiveIntensity;

    for (let i = 0; i < layoutSpec.satelliteIsletCount; i += 1) {
      computeSatelliteIsletTransformInto(_satTransformBuf, i, 0, true);
      const endX = _satTransformBuf.x;
      const endY = _satTransformBuf.y + 0.5;
      const endZ = _satTransformBuf.z;
      const rLen = Math.hypot(endX, endZ) || 1;
      const startX = (endX / rLen) * SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS;
      const startZ = (endZ / rLen) * SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS;
      computeSkyBridgeSpanTransformInto(
        _skyBridgeSpanBuf,
        startX,
        SKY_BRIDGE_ANCHOR_INNER_Y_METERS,
        startZ,
        endX,
        endY,
        endZ,
      );
      _tmpPos.set(_skyBridgeSpanBuf.midX, _skyBridgeSpanBuf.midY, _skyBridgeSpanBuf.midZ);
      _tmpEuler.set(_skyBridgeSpanBuf.pitchRad, _skyBridgeSpanBuf.yawRad, 0, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(1, 1, _skyBridgeSpanBuf.length);
      _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
      bridgeMesh.setMatrixAt(i, _tmpMat4);
      bridgeMesh.setColorAt(i, _skyBridgeTintColor);
    }
    bridgeMesh.instanceMatrix.needsUpdate = true;
    if (bridgeMesh.instanceColor) bridgeMesh.instanceColor.needsUpdate = true;
    bridgeMesh.computeBoundingSphere();
  }, [
    hasSkyBridges,
    layoutSpec.satelliteIsletCount,
    nightIntensity,
    skyBridgeResources,
    skyBridgesSnapshot,
  ]);

  // Sync Phase 138 arched bridges lantern emissive tint with active mode, masonry %, and nightIntensity
  useEffect(() => {
    if (!archedBridgesResources || !hasArchedBridges || !archedBridgesSnapshot) return;
    computeArchedBridgesLanternGlowInto(
      _bridgesGlowBuf,
      archedBridgesSnapshot.bridgesMode,
      archedBridgesSnapshot.masonryIntegrityPercent,
      nightIntensity,
      0,
      true,
    );
    _bridgesEmissiveColor.set(_bridgesGlowBuf.lanternHex);
    archedBridgesResources.bridgesMat.emissive.copy(_bridgesEmissiveColor);
    archedBridgesResources.bridgesMat.emissiveIntensity = _bridgesGlowBuf.emissiveIntensity;
  }, [archedBridgesResources, archedBridgesSnapshot, hasArchedBridges, nightIntensity]);

  // Sync Phase 137 stylized water shader uniforms with active mode, clarity %, and nightIntensity
  useEffect(() => {
    if (!stylizedWaterResources || !hasWaterShader || !stylizedWaterSnapshot) return;
    computeStylizedWaterUniformsInto(
      _waterUniformsBuf,
      stylizedWaterSnapshot.waterMode,
      stylizedWaterSnapshot.surfaceClarityPercent,
      nightIntensity,
      0,
      true,
    );
    const u = stylizedWaterResources.waterMat.uniforms;
    _waterShallowColor.set(_waterUniformsBuf.shallowHex);
    _waterDeepColor.set(_waterUniformsBuf.deepHex);
    _waterFoamColor.set(_waterUniformsBuf.foamHex);
    (u.uShallowColor.value as THREE.Color).copy(_waterShallowColor);
    (u.uDeepColor.value as THREE.Color).copy(_waterDeepColor);
    (u.uFoamColor.value as THREE.Color).copy(_waterFoamColor);
    u.uWaveAmp.value = _waterUniformsBuf.waveAmp;
    u.uWaveFreq.value = _waterUniformsBuf.waveFreq;
    u.uFoamWidth.value = _waterUniformsBuf.foamWidth;
    u.uDepthContrast.value = _waterUniformsBuf.depthContrast;
    u.uClarity.value = _waterUniformsBuf.clarityFactor;
    u.uNight.value = _waterUniformsBuf.nightFactor;
    u.uTime.value = 0;
  }, [hasWaterShader, nightIntensity, stylizedWaterResources, stylizedWaterSnapshot]);

  // Sync Phase 136 canal water-glow emissive tint with active mode, stone seal %, and nightIntensity
  useEffect(() => {
    if (!centralCanalResources || !hasCentralCanal || !centralCanalSnapshot) return;
    const preset = CENTRAL_CANAL_MODE_PRESETS[centralCanalSnapshot.canalMode];
    _canalEmissiveColor.set(preset.glowEmissiveHex);
    centralCanalResources.canalMat.emissive.copy(_canalEmissiveColor);
    computeCentralCanalShimmerInto(
      _canalShimmerBuf,
      centralCanalSnapshot.canalMode,
      centralCanalSnapshot.stoneSealPercent,
      nightIntensity,
      0,
      true,
    );
    centralCanalResources.canalMat.emissiveIntensity = _canalShimmerBuf.emissiveIntensity;
  }, [
    centralCanalResources,
    centralCanalSnapshot,
    hasCentralCanal,
    nightIntensity,
  ]);

  // Apply warm ground-bounce tint to main island material when Phase 133 daylight rig is active
  useEffect(() => {
    if (!hasDaylight || !daylightSnapshot) {
      resources.islandMat.emissive.copy(_COLOR_BASE_ISLAND_EMISSIVE);
      resources.islandMat.emissiveIntensity = 0;
      return;
    }
    computeCityDaylightRigInto(
      _daylightRigBuf,
      daylightSnapshot.daylightMode,
      daylightSnapshot.mirrorClarityPercent,
      nightIntensity,
      0,
      true,
    );
    _daylightGroundBounceColor.set(_daylightRigBuf.groundBounceHex);
    resources.islandMat.emissive.copy(_daylightGroundBounceColor);
    resources.islandMat.emissiveIntensity = Math.min(
      0.24,
      Math.max(0.05, _daylightRigBuf.groundBounceStrength * 0.28),
    );
    if (daylightResources) {
      _daylightEmissiveColor.set(_daylightRigBuf.beaconTintHex);
      daylightResources.canopyMat.emissive.copy(_daylightEmissiveColor);
      daylightResources.canopyMat.emissiveIntensity = Math.min(
        1.15,
        Math.max(0.28, _daylightRigBuf.warmGlowFactor * 0.72),
      );
    }
  }, [daylightResources, daylightSnapshot, hasDaylight, nightIntensity, resources.islandMat]);

  // Sync emissive intensity with nightIntensity & stability/hover without re-creating material
  useEffect(() => {
    const stabilityRatio = Math.max(0.4, snapshot.aetherStabilityPercent * 0.01);
    const hoverBoost = hovered ? 0.35 : 0;
    const targetEmissive =
      (0.55 + nightIntensity * 0.45 + hoverBoost) * stabilityRatio;
    resources.instanceMat.emissiveIntensity = Math.min(1.8, Math.max(0.35, targetEmissive));
    if (snapshot.altitudeMode === 'high_aether_harvest') {
      resources.instanceMat.emissive.set('#22d3ee');
    } else if (snapshot.altitudeMode === 'low_canopy_shelter') {
      resources.instanceMat.emissive.set('#34d399');
    } else {
      resources.instanceMat.emissive.set('#0891b2');
    }
  }, [hovered, nightIntensity, resources.instanceMat, snapshot.aetherStabilityPercent, snapshot.altitudeMode]);

  // Initialize per-instance transforms & colors (runs on mount or quality change)
  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const { innerRingCount, outerRingCount, satelliteCount } = layoutSpec;
    let idx = 0;

    // Inner glowing crystal ring (golden-amber segments)
    for (let i = 0; i < innerRingCount; i += 1) {
      const ang = (i / innerRingCount) * Math.PI * 2;
      _skyInstObj.position.set(Math.cos(ang) * 19.5, 1.4, Math.sin(ang) * 19.5);
      _skyInstObj.rotation.set(0, -ang, Math.PI / 2);
      _skyInstObj.scale.set(0.38, 2.35, 0.38);
      _skyInstObj.updateMatrix();
      mesh.setMatrixAt(idx, _skyInstObj.matrix);
      _skyInstColor.copy(i % 2 === 0 ? _COLOR_GOLD : _COLOR_ICE_CYAN);
      mesh.setColorAt(idx, _skyInstColor);
      idx += 1;
    }

    // Outer glowing crystal ring (turquoise segments)
    for (let i = 0; i < outerRingCount; i += 1) {
      const ang = (i / outerRingCount) * Math.PI * 2;
      _skyInstObj.position.set(Math.cos(ang) * 25.0, -3.2, Math.sin(ang) * 25.0);
      _skyInstObj.rotation.set(0.18, -ang, Math.PI / 2);
      _skyInstObj.scale.set(0.45, 2.9, 0.45);
      _skyInstObj.updateMatrix();
      mesh.setMatrixAt(idx, _skyInstObj.matrix);
      _skyInstColor.copy(i % 3 === 0 ? _COLOR_GOLD : _COLOR_TURQUOISE);
      mesh.setColorAt(idx, _skyInstColor);
      idx += 1;
    }

    // Orbiting floating satellite rocks & crystal shards
    for (let i = 0; i < satelliteCount; i += 1) {
      const ang = (i / satelliteCount) * Math.PI * 2 + 0.3;
      const rad = 22 + (i % 4) * 3.8;
      const yOff = -10 + (i % 5) * 3.4;
      const s = 0.85 + (i % 3) * 0.48;
      _skyInstObj.position.set(Math.cos(ang) * rad, yOff, Math.sin(ang) * rad);
      _skyInstObj.rotation.set(i * 0.5, ang, i * 0.3);
      _skyInstObj.scale.set(s, s * (i % 3 === 0 ? 1.8 : 1.0), s);
      _skyInstObj.updateMatrix();
      mesh.setMatrixAt(idx, _skyInstObj.matrix);
      if (i % 3 === 0) {
        _skyInstColor.copy(_COLOR_TURQUOISE);
      } else if (i % 2 === 0) {
        _skyInstColor.copy(_COLOR_SLATE_ROCK);
      } else {
        _skyInstColor.copy(_COLOR_MOSS_ROCK);
      }
      mesh.setColorAt(idx, _skyInstColor);
      idx += 1;
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [layoutSpec]);

  // Initialize Phase 132 satellite islet transforms & mode tinting (0 alloc on updates)
  useEffect(() => {
    const satMesh = satelliteInstancedRef.current;
    if (!satMesh || !hasSatellites || layoutSpec.satelliteIsletCount <= 0) return;
    const mode = satelliteSnapshot?.clusterMode ?? 'solar_relay_array';
    const preset = SATELLITE_ISLETS_MODE_PRESETS[mode];
    _satTintColor.set(preset.tintHex);

    for (let i = 0; i < layoutSpec.satelliteIsletCount; i += 1) {
      computeSatelliteIsletTransformInto(_satTransformBuf, i, 0, true);
      _skyInstObj.position.set(_satTransformBuf.x, _satTransformBuf.y, _satTransformBuf.z);
      _skyInstObj.rotation.set(0, _satTransformBuf.rotY, 0);
      _skyInstObj.scale.setScalar(_satTransformBuf.scale);
      _skyInstObj.updateMatrix();
      satMesh.setMatrixAt(i, _skyInstObj.matrix);
      satMesh.setColorAt(i, _satTintColor);
    }
    satMesh.instanceMatrix.needsUpdate = true;
    if (satMesh.instanceColor) satMesh.instanceColor.needsUpdate = true;
    satMesh.computeBoundingSphere();
  }, [hasSatellites, layoutSpec.satelliteIsletCount, satelliteSnapshot?.clusterMode]);

  // Initialize Phase 134 stylized horizon clouds transforms & palette tinting (0 alloc on updates)
  useEffect(() => {
    const cloudMesh = cloudsInstancedRef.current;
    if (!cloudMesh || !hasClouds || !cloudsResources || layoutSpec.cloudCount <= 0) return;
    const mode = cloudsSnapshot?.cloudsMode ?? 'cirrus_trade_veil';
    const harmony = cloudsSnapshot?.cloudHarmonyPercent ?? 100;
    computeSkyHorizonPaletteInto(_cloudPaletteBuf, mode, harmony, nightIntensity, 0, true);
    _cloudTintColor.set(_cloudPaletteBuf.cloudTintHex);
    _cloudEmissiveColor.set(_cloudPaletteBuf.cloudEmissiveHex);
    cloudsResources.cloudMat.emissive.copy(_cloudEmissiveColor);
    cloudsResources.cloudMat.emissiveIntensity = _cloudPaletteBuf.emissiveIntensity;
    cloudsResources.cloudMat.opacity = 0.72 + _cloudPaletteBuf.softnessFactor * 0.2;

    for (let i = 0; i < layoutSpec.cloudCount; i += 1) {
      computeStylizedCloudTransformInto(_cloudTransformBuf, i, 0, mode, true);
      _skyInstObj.position.set(_cloudTransformBuf.x, _cloudTransformBuf.y, _cloudTransformBuf.z);
      _skyInstObj.rotation.set(0, _cloudTransformBuf.rotY, 0);
      _skyInstObj.scale.set(
        _cloudTransformBuf.scaleX,
        _cloudTransformBuf.scaleY,
        _cloudTransformBuf.scaleZ,
      );
      _skyInstObj.updateMatrix();
      cloudMesh.setMatrixAt(i, _skyInstObj.matrix);
      cloudMesh.setColorAt(i, _cloudTintColor);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
    if (cloudMesh.instanceColor) cloudMesh.instanceColor.needsUpdate = true;
    cloudMesh.computeBoundingSphere();
  }, [
    cloudsResources,
    cloudsSnapshot?.cloudHarmonyPercent,
    cloudsSnapshot?.cloudsMode,
    hasClouds,
    layoutSpec.cloudCount,
    nightIntensity,
  ]);

  // Initialize Phase 135 orbital camera tracking beacon transforms & mode tinting (0 alloc on updates)
  useEffect(() => {
    const beaconMesh = orbitalBeaconsRef.current;
    if (
      !beaconMesh ||
      !hasOrbitalCamera ||
      !orbitalBeaconResources ||
      layoutSpec.orbitalBeaconCount <= 0
    ) {
      return;
    }
    const mode = orbitalCameraSnapshot?.cameraMode ?? 'panoramic_trade_orbit';
    const preset = CITY_ORBITAL_CAMERA_MODE_PRESETS[mode];
    const calFactor = Math.max(0.45, (orbitalCameraSnapshot?.lensCalibrationPercent ?? 100) * 0.01);
    _orbitalBeaconTintColor.set(preset.beaconTintHex);
    _orbitalBeaconEmissiveColor.set(preset.beaconEmissiveHex);
    orbitalBeaconResources.beaconMat.emissive.copy(_orbitalBeaconEmissiveColor);
    orbitalBeaconResources.beaconMat.emissiveIntensity = Math.min(
      1.15,
      Math.max(0.28, (0.42 + nightIntensity * 0.4) * calFactor),
    );

    for (let i = 0; i < layoutSpec.orbitalBeaconCount; i += 1) {
      computeOrbitalBeaconTransformInto(_orbitalBeaconBuf, i, 0, mode, true);
      _skyInstObj.position.set(_orbitalBeaconBuf.x, _orbitalBeaconBuf.y, _orbitalBeaconBuf.z);
      _skyInstObj.rotation.set(
        _orbitalBeaconBuf.rotX,
        _orbitalBeaconBuf.rotY,
        _orbitalBeaconBuf.rotZ,
      );
      _skyInstObj.scale.setScalar(_orbitalBeaconBuf.scale);
      _skyInstObj.updateMatrix();
      beaconMesh.setMatrixAt(i, _skyInstObj.matrix);
      beaconMesh.setColorAt(i, _orbitalBeaconTintColor);
    }
    beaconMesh.instanceMatrix.needsUpdate = true;
    if (beaconMesh.instanceColor) beaconMesh.instanceColor.needsUpdate = true;
    beaconMesh.computeBoundingSphere();
  }, [
    hasOrbitalCamera,
    layoutSpec.orbitalBeaconCount,
    nightIntensity,
    orbitalBeaconResources,
    orbitalCameraSnapshot?.cameraMode,
    orbitalCameraSnapshot?.lensCalibrationPercent,
  ]);

  // Pre-computed active bonus summary string for the Persian WorldHtml badge
  const activeBonusSummaryFa = useMemo(() => {
    const preset = SKY_ISLAND_ALTITUDE_PRESETS[snapshot.altitudeMode];
    const parts: string[] = [];
    if (snapshot.energyBonusPercent > 0) {
      parts.push(`+${snapshot.energyBonusPercent.toLocaleString('fa-IR')}٪ انرژی`);
    }
    if (snapshot.tradeBonusPercent > 0) {
      parts.push(`+${snapshot.tradeBonusPercent.toLocaleString('fa-IR')}٪ تجارت`);
    }
    if (snapshot.wisdomBonusPercent > 0) {
      parts.push(`+${snapshot.wisdomBonusPercent.toLocaleString('fa-IR')}٪ خرد`);
    }
    if (snapshot.resilienceBonusPercent > 0) {
      parts.push(`+${snapshot.resilienceBonusPercent.toLocaleString('fa-IR')}٪ آرامش`);
    }
    if (parts.length === 0) {
      return preset.shortLabelFa;
    }
    return parts.join(' · ');
  }, [snapshot]);

  // Strict Zero-Allocation animation loop
  useFrame((state, delta) => {
    const root = rootGroupRef.current;
    const mesh = instancedRef.current;
    const dt = Math.min(0.1, Number.isFinite(delta) ? delta : 0.016);

    // Exponentially damp island hover height toward active altitude preset
    const targetHeight = baseGroundY + snapshot.hoverHeightMeters;
    heightRef.current = THREE.MathUtils.damp(heightRef.current, targetHeight, 2.2, dt);

    if (prefersReducedMotion) {
      if (root) {
        root.position.y = heightRef.current;
      }
      return;
    }

    const t = state.clock.elapsedTime;
    bobOffsetRef.current = Math.sin(t * 0.55) * 1.65;
    if (root) {
      root.position.y = heightRef.current + bobOffsetRef.current;
    }

    if (!mesh) return;
    const { innerRingCount, outerRingCount, satelliteCount } = layoutSpec;
    let idx = 0;

    // 1. Inner luminous crystal ring rotation
    const innerSpin = t * 0.28;
    for (let i = 0; i < innerRingCount; i += 1) {
      const ang = (i / innerRingCount) * Math.PI * 2 + innerSpin;
      _skyInstObj.position.set(
        Math.cos(ang) * 19.5,
        1.4 + Math.sin(t * 1.3 + i * 0.7) * 0.45,
        Math.sin(ang) * 19.5,
      );
      _skyInstObj.rotation.set(0, -ang, Math.PI / 2);
      _skyInstObj.scale.set(0.38, 2.35, 0.38);
      _skyInstObj.updateMatrix();
      mesh.setMatrixAt(idx, _skyInstObj.matrix);
      idx += 1;
    }

    // 2. Outer luminous crystal ring counter-rotation
    const outerSpin = -t * 0.17;
    for (let i = 0; i < outerRingCount; i += 1) {
      const ang = (i / outerRingCount) * Math.PI * 2 + outerSpin;
      _skyInstObj.position.set(
        Math.cos(ang) * 25.0,
        -3.2 + Math.cos(t * 1.1 + i * 0.5) * 0.65,
        Math.sin(ang) * 25.0,
      );
      _skyInstObj.rotation.set(0.18, -ang, Math.PI / 2);
      _skyInstObj.scale.set(0.45, 2.9, 0.45);
      _skyInstObj.updateMatrix();
      mesh.setMatrixAt(idx, _skyInstObj.matrix);
      idx += 1;
    }

    // 3. Orbiting satellite rocks & crystal shards
    const satSpin = t * 0.09;
    for (let i = 0; i < satelliteCount; i += 1) {
      const ang = (i / satelliteCount) * Math.PI * 2 + 0.3 + satSpin;
      const rad = 22 + (i % 4) * 3.8;
      const yOff = -10 + (i % 5) * 3.4 + Math.sin(t * 0.9 + i * 1.3) * 1.1;
      const s = 0.85 + (i % 3) * 0.48;
      _skyInstObj.position.set(Math.cos(ang) * rad, yOff, Math.sin(ang) * rad);
      _skyInstObj.rotation.set(t * 0.22 + i * 0.5, ang, i * 0.3);
      _skyInstObj.scale.set(s, s * (i % 3 === 0 ? 1.8 : 1.0), s);
      _skyInstObj.updateMatrix();
      mesh.setMatrixAt(idx, _skyInstObj.matrix);
      idx += 1;
    }

    mesh.instanceMatrix.needsUpdate = true;

    // 4. Phase 132 satellite islets gentle orbital sway (halted completely in ultra_cool / prefersReducedMotion)
    const satMesh = satelliteInstancedRef.current;
    if (satMesh && !isLowQuality && layoutSpec.satelliteIsletCount > 0) {
      for (let i = 0; i < layoutSpec.satelliteIsletCount; i += 1) {
        computeSatelliteIsletTransformInto(_satTransformBuf, i, t, false);
        _skyInstObj.position.set(_satTransformBuf.x, _satTransformBuf.y, _satTransformBuf.z);
        _skyInstObj.rotation.set(0, _satTransformBuf.rotY, 0);
        _skyInstObj.scale.setScalar(_satTransformBuf.scale);
        _skyInstObj.updateMatrix();
        satMesh.setMatrixAt(i, _skyInstObj.matrix);
      }
      satMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Phase 133 warm daylight heliostat canopy rotation & glow pulse (0 alloc; halted in ultra_cool / reducedMotion)
    const canopyMesh = daylightCanopyRef.current;
    if (canopyMesh && hasDaylight && daylightSnapshot && !isLowQuality) {
      computeCityDaylightRigInto(
        _daylightRigBuf,
        daylightSnapshot.daylightMode,
        daylightSnapshot.mirrorClarityPercent,
        nightIntensity,
        t,
        false,
      );
      canopyMesh.rotation.y = _daylightRigBuf.prismSpinRad;
      canopyMesh.rotation.x = Math.sin(t * 0.25) * 0.04;
      if (daylightResources) {
        daylightResources.canopyMat.emissiveIntensity = Math.min(
          1.2,
          Math.max(0.28, _daylightRigBuf.warmGlowFactor * 0.72),
        );
      }
    }

    // 6. Phase 134 stylized horizon clouds gentle drift (0 alloc; halted in ultra_cool / reducedMotion)
    const cloudMesh = cloudsInstancedRef.current;
    if (cloudMesh && hasClouds && cloudsSnapshot && !isLowQuality && layoutSpec.cloudCount > 0) {
      const mode = cloudsSnapshot.cloudsMode;
      for (let i = 0; i < layoutSpec.cloudCount; i += 1) {
        computeStylizedCloudTransformInto(_cloudTransformBuf, i, t, mode, false);
        _skyInstObj.position.set(_cloudTransformBuf.x, _cloudTransformBuf.y, _cloudTransformBuf.z);
        _skyInstObj.rotation.set(0, _cloudTransformBuf.rotY, 0);
        _skyInstObj.scale.set(
          _cloudTransformBuf.scaleX,
          _cloudTransformBuf.scaleY,
          _cloudTransformBuf.scaleZ,
        );
        _skyInstObj.updateMatrix();
        cloudMesh.setMatrixAt(i, _skyInstObj.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;
      if (cloudsResources) {
        computeSkyHorizonPaletteInto(
          _cloudPaletteBuf,
          mode,
          cloudsSnapshot.cloudHarmonyPercent,
          nightIntensity,
          t,
          false,
        );
        cloudsResources.cloudMat.emissiveIntensity = _cloudPaletteBuf.emissiveIntensity;
      }
    }

    // 7. Phase 135 orbital camera tracking beacons gentle 360-degree sweep (0 alloc; halted in ultra_cool / reducedMotion)
    const beaconMesh = orbitalBeaconsRef.current;
    if (
      beaconMesh &&
      hasOrbitalCamera &&
      orbitalCameraSnapshot &&
      !isLowQuality &&
      layoutSpec.orbitalBeaconCount > 0
    ) {
      const mode = orbitalCameraSnapshot.cameraMode;
      for (let i = 0; i < layoutSpec.orbitalBeaconCount; i += 1) {
        computeOrbitalBeaconTransformInto(_orbitalBeaconBuf, i, t, mode, false);
        _skyInstObj.position.set(_orbitalBeaconBuf.x, _orbitalBeaconBuf.y, _orbitalBeaconBuf.z);
        _skyInstObj.rotation.set(
          _orbitalBeaconBuf.rotX,
          _orbitalBeaconBuf.rotY,
          _orbitalBeaconBuf.rotZ,
        );
        _skyInstObj.scale.setScalar(_orbitalBeaconBuf.scale);
        _skyInstObj.updateMatrix();
        beaconMesh.setMatrixAt(i, _skyInstObj.matrix);
      }
      beaconMesh.instanceMatrix.needsUpdate = true;
    }

    // 8. Phase 136 central turquoise ring canal gentle shimmer (0 alloc; halted in ultra_cool / reducedMotion)
    const canalMesh = centralCanalMeshRef.current;
    if (canalMesh && hasCentralCanal && centralCanalSnapshot && centralCanalResources && !isLowQuality) {
      computeCentralCanalShimmerInto(
        _canalShimmerBuf,
        centralCanalSnapshot.canalMode,
        centralCanalSnapshot.stoneSealPercent,
        nightIntensity,
        t,
        false,
      );
      canalMesh.position.y = _canalShimmerBuf.waterOffsetY;
      centralCanalResources.canalMat.emissiveIntensity = _canalShimmerBuf.emissiveIntensity;
    }

    // 9. Phase 137 stylized water shader waves & foam pulse (0 alloc; halted in ultra_cool / reducedMotion)
    const waterMesh = stylizedWaterMeshRef.current;
    if (
      waterMesh &&
      hasWaterShader &&
      stylizedWaterSnapshot &&
      stylizedWaterResources &&
      !isLowQuality
    ) {
      computeStylizedWaterUniformsInto(
        _waterUniformsBuf,
        stylizedWaterSnapshot.waterMode,
        stylizedWaterSnapshot.surfaceClarityPercent,
        nightIntensity,
        t,
        false,
      );
      const u = stylizedWaterResources.waterMat.uniforms;
      u.uTime.value = t;
      u.uWaveAmp.value = _waterUniformsBuf.waveAmp;
      u.uFoamWidth.value = _waterUniformsBuf.foamWidth;
      u.uClarity.value = _waterUniformsBuf.clarityFactor;
      u.uNight.value = _waterUniformsBuf.nightFactor;
      waterMesh.position.y = STYLIZED_WATER_RING_SURFACE_Y + _waterUniformsBuf.waveOffsetY;
    }

    // 10. Phase 138 arched canal bridges gentle lantern pulse (0 alloc; halted in ultra_cool / reducedMotion)
    const bridgesMesh = archedBridgesMeshRef.current;
    if (
      bridgesMesh &&
      hasArchedBridges &&
      archedBridgesSnapshot &&
      archedBridgesResources &&
      !isLowQuality
    ) {
      computeArchedBridgesLanternGlowInto(
        _bridgesGlowBuf,
        archedBridgesSnapshot.bridgesMode,
        archedBridgesSnapshot.masonryIntegrityPercent,
        nightIntensity,
        t,
        false,
      );
      archedBridgesResources.bridgesMat.emissiveIntensity = _bridgesGlowBuf.emissiveIntensity;
    }

    // 11. Phase 139 suspended sky bridge connectors tracking orbiting islets (0 alloc; halted in ultra_cool / reducedMotion)
    const skyBridgeMesh = skyBridgeConnectorsRef.current;
    if (
      skyBridgeMesh &&
      hasSkyBridges &&
      skyBridgesSnapshot &&
      skyBridgeResources &&
      !isLowQuality &&
      layoutSpec.satelliteIsletCount > 0
    ) {
      computeSkyBridgeGlowInto(
        _skyBridgeGlowBuf,
        skyBridgesSnapshot.skyBridgesMode,
        skyBridgesSnapshot.cableTensionPercent,
        nightIntensity,
        t,
        false,
      );
      skyBridgeResources.bridgeMat.emissiveIntensity = _skyBridgeGlowBuf.emissiveIntensity;
      for (let i = 0; i < layoutSpec.satelliteIsletCount; i += 1) {
        computeSatelliteIsletTransformInto(_satTransformBuf, i, t, false);
        const endX = _satTransformBuf.x;
        const endY = _satTransformBuf.y + 0.5;
        const endZ = _satTransformBuf.z;
        const rLen = Math.hypot(endX, endZ) || 1;
        const startX = (endX / rLen) * SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS;
        const startZ = (endZ / rLen) * SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS;
        computeSkyBridgeSpanTransformInto(
          _skyBridgeSpanBuf,
          startX,
          SKY_BRIDGE_ANCHOR_INNER_Y_METERS,
          startZ,
          endX,
          endY,
          endZ,
        );
        _tmpPos.set(_skyBridgeSpanBuf.midX, _skyBridgeSpanBuf.midY, _skyBridgeSpanBuf.midZ);
        _tmpEuler.set(_skyBridgeSpanBuf.pitchRad, _skyBridgeSpanBuf.yawRad, 0, 'YXZ');
        _tmpQuat.setFromEuler(_tmpEuler);
        _tmpScale.set(1, 1, _skyBridgeSpanBuf.length);
        _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
        skyBridgeMesh.setMatrixAt(i, _tmpMat4);
      }
      skyBridgeMesh.instanceMatrix.needsUpdate = true;
    }

    // 12. Phase 140 fountains & decorative waterfalls fixed-memory particle pool (0 alloc; halted in ultra_cool / reducedMotion)
    if (
      hasWaterParticles &&
      waterParticlesSnapshot &&
      waterParticleResources &&
      !isLowQuality &&
      layoutSpec.waterParticleCount > 0
    ) {
      computeWaterFeatureVisualParamsInto(
        _waterParticlesVisualBuf,
        waterParticlesSnapshot.particlesMode,
        waterParticlesSnapshot.nozzleClarityPercent,
        nightIntensity,
        t,
        false,
      );
      waterParticleResources.particlesMat.opacity = _waterParticlesVisualBuf.opacity;
      fillWaterFeatureParticlesInto(
        waterParticleResources.positions,
        waterParticleResources.colors,
        layoutSpec.waterParticleCount,
        waterParticlesSnapshot.particlesMode,
        waterParticlesSnapshot.nozzleClarityPercent,
        t,
        false,
      );
      waterParticleResources.posAttr.needsUpdate = true;
    }
  });

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelectSkyIsland?.();
  };

  return (
    <group
      ref={rootGroupRef}
      position={[worldX, baseGroundY + snapshot.hoverHeightMeters, worldZ]}
      name="sky_island_citadel_root"
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Draw Call #1: Merged vertex-colored Low-Poly island body + Aether Citadel */}
      <mesh
        geometry={resources.islandGeo}
        material={resources.islandMat}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
      />

      {/* Draw Call #2: Instanced concentric luminous crystal rings + floating satellite rocks */}
      <instancedMesh
        ref={instancedRef}
        args={[resources.instanceGeo, resources.instanceMat, layoutSpec.totalCount]}
        frustumCulled={false}
      />

      {/* Draw Call #3 (Phase 132 — ONLY when constructed): Instanced orbiting satellite islets */}
      {hasSatellites && satelliteResources && layoutSpec.satelliteIsletCount > 0 && (
        <instancedMesh
          ref={satelliteInstancedRef}
          args={[
            satelliteResources.isletGeo,
            satelliteResources.isletMat,
            layoutSpec.satelliteIsletCount,
          ]}
          frustumCulled={false}
        />
      )}

      {/* Draw Call #4 (Phase 133 — ONLY when constructed): Merged warm daylight heliostat sun-prism canopy */}
      {hasDaylight && daylightResources && (
        <mesh
          ref={daylightCanopyRef}
          geometry={daylightResources.canopyGeo}
          material={daylightResources.canopyMat}
          castShadow={false}
          receiveShadow={false}
        />
      )}

      {/* Draw Call #5 (Phase 134 — ONLY when constructed): Instanced soft low-poly horizon clouds */}
      {hasClouds && cloudsResources && layoutSpec.cloudCount > 0 && (
        <instancedMesh
          ref={cloudsInstancedRef}
          args={[
            cloudsResources.cloudGeo,
            cloudsResources.cloudMat,
            layoutSpec.cloudCount,
          ]}
          frustumCulled={false}
        />
      )}

      {/* Draw Call #6 (Phase 135 — ONLY when constructed): Instanced 360-degree orbital camera tracking beacons */}
      {hasOrbitalCamera && orbitalBeaconResources && layoutSpec.orbitalBeaconCount > 0 && (
        <instancedMesh
          ref={orbitalBeaconsRef}
          args={[
            orbitalBeaconResources.beaconGeo,
            orbitalBeaconResources.beaconMat,
            layoutSpec.orbitalBeaconCount,
          ]}
          frustumCulled={false}
        />
      )}

      {/* Draw Call #7 (Phase 136 — ONLY when constructed): Merged carved-stone central turquoise ring canal */}
      {hasCentralCanal && centralCanalResources && (
        <mesh
          ref={centralCanalMeshRef}
          geometry={centralCanalResources.canalGeo}
          material={centralCanalResources.canalMat}
          castShadow={false}
          receiveShadow={graphicsQuality === 'high'}
        />
      )}

      {/* Draw Call #8 (Phase 137 — ONLY when constructed): Lightweight mobile GLSL stylized water surface */}
      {hasWaterShader && stylizedWaterResources && (
        <mesh
          ref={stylizedWaterMeshRef}
          geometry={stylizedWaterResources.waterGeo}
          material={stylizedWaterResources.waterMat}
          position={[0, STYLIZED_WATER_RING_SURFACE_Y, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
          castShadow={false}
          receiveShadow={false}
        />
      )}

      {/* Draw Call #9 (Phase 138 — ONLY when constructed): Merged 4 main + 4 secondary arched canal bridges */}
      {hasArchedBridges && archedBridgesResources && (
        <mesh
          ref={archedBridgesMeshRef}
          geometry={archedBridgesResources.bridgesGeo}
          material={archedBridgesResources.bridgesMat}
          castShadow={graphicsQuality === 'high'}
          receiveShadow={graphicsQuality === 'high'}
        />
      )}

      {/* Draw Call #10 (Phase 139 — ONLY when constructed): Instanced luminous suspended sky bridges to satellite islets */}
      {hasSkyBridges && skyBridgeResources && layoutSpec.satelliteIsletCount > 0 && (
        <instancedMesh
          ref={skyBridgeConnectorsRef}
          args={[
            skyBridgeResources.bridgeGeo,
            skyBridgeResources.bridgeMat,
            layoutSpec.satelliteIsletCount,
          ]}
          frustumCulled={false}
        />
      )}

      {/* Draw Call #11 (Phase 140 — ONLY when constructed): Fixed-memory decorative fountains & rim waterfalls <points> */}
      {hasWaterParticles && waterParticleResources && layoutSpec.waterParticleCount > 0 && (
        <points
          ref={waterParticlesRef}
          geometry={waterParticleResources.particlesGeo}
          material={waterParticleResources.particlesMat}
          frustumCulled={false}
          renderOrder={3}
        />
      )}

      {/* Interactive Persian WorldHtml badge */}
      <SkyIslandWaves3To4Layer3D
        saveId={saveId}
        graphicsQuality={graphicsQuality}
        thermalPresetId={thermalPresetId}
        prefersReducedMotion={prefersReducedMotion}
      />
      <SkyIslandWaves5To6Layer3D
        saveId={saveId}
        graphicsQuality={graphicsQuality}
        thermalPresetId={thermalPresetId}
        prefersReducedMotion={prefersReducedMotion}
      />
      <SkyIslandWaves7To8Layer3D
        saveId={saveId}
        graphicsQuality={graphicsQuality}
        thermalPresetId={thermalPresetId}
        prefersReducedMotion={prefersReducedMotion}
      />
      <SkyIslandWaves9To10Layer3D
        saveId={saveId}
        graphicsQuality={graphicsQuality}
        thermalPresetId={thermalPresetId}
        prefersReducedMotion={prefersReducedMotion}
      />
      <WorldHtml
        position={[
          0,
          hasWaterParticles
            ? 34.6
            : hasSkyBridges
              ? 33.6
              : hasArchedBridges
                ? 32.8
                : hasWaterShader
                  ? 32.0
                  : hasCentralCanal
                    ? 31.2
                    : hasOrbitalCamera
                      ? 30.2
                      : hasClouds
                        ? 28.8
                        : hasDaylight
                          ? 27.5
                          : 24.5,
          0,
        ]}
        center
        distanceFactor={360}
        zIndexRange={[14, 2]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            onSelectSkyIsland?.();
          }}
          className={`min-h-[44px] min-w-[140px] cursor-pointer select-none whitespace-nowrap rounded-2xl border px-3 py-1.5 text-center shadow-xl transition active:scale-95 ${
            snapshot.isCriticalStability ||
            satelliteSnapshot?.isCriticalTether ||
            daylightSnapshot?.isCriticalClarity ||
            cloudsSnapshot?.isCriticalHarmony ||
            orbitalCameraSnapshot?.isCriticalCalibration ||
            centralCanalSnapshot?.isCriticalSeal ||
            stylizedWaterSnapshot?.isCriticalClarity ||
            archedBridgesSnapshot?.isCriticalMasonry ||
            skyBridgesSnapshot?.isCriticalTension ||
            waterParticlesSnapshot?.isCriticalNozzle
              ? 'border-amber-400/90 bg-slate-950/95 text-amber-100'
              : hasWaterParticles
                ? 'border-cyan-200/95 bg-[#031c2e]/95 text-cyan-50 hover:border-cyan-100'
                : hasSkyBridges
                  ? 'border-teal-300/95 bg-[#042322]/95 text-teal-50 hover:border-teal-200'
                  : hasArchedBridges
                    ? 'border-amber-300/95 bg-[#1b160c]/95 text-amber-50 hover:border-amber-200'
                    : hasWaterShader
                      ? 'border-sky-300/95 bg-[#041f33]/95 text-sky-50 hover:border-sky-200'
                      : hasCentralCanal
                        ? 'border-cyan-300/90 bg-[#051d2e]/95 text-cyan-50 hover:border-cyan-200'
                        : hasOrbitalCamera
                          ? 'border-teal-300/85 bg-[#061826]/95 text-teal-50 hover:border-teal-200'
                          : hasClouds
                            ? 'border-sky-300/80 bg-[#07162b]/95 text-sky-50 hover:border-sky-200'
                            : hasDaylight
                              ? 'border-amber-300/80 bg-[#0b1526]/95 text-amber-50 hover:border-amber-200'
                              : 'border-cyan-400/75 bg-[#061124]/95 text-cyan-50 hover:border-cyan-300'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-black">
            <span>
              جزیره شناور · {snapshot.altitudeShortLabelFa}
              {hasWaterParticles && waterParticlesSnapshot
                ? ` · ${waterParticlesSnapshot.modeShortLabelFa}`
                : hasSkyBridges && skyBridgesSnapshot
                  ? ` · ${skyBridgesSnapshot.modeShortLabelFa}`
                  : hasArchedBridges && archedBridgesSnapshot
                    ? ` · ${archedBridgesSnapshot.modeShortLabelFa}`
                    : hasWaterShader && stylizedWaterSnapshot
                      ? ` · ${stylizedWaterSnapshot.modeShortLabelFa}`
                      : hasCentralCanal && centralCanalSnapshot
                        ? ` · ${centralCanalSnapshot.modeShortLabelFa}`
                        : hasOrbitalCamera && orbitalCameraSnapshot
                          ? ` · ${orbitalCameraSnapshot.modeShortLabelFa}`
                          : hasClouds && cloudsSnapshot
                            ? ` · ${cloudsSnapshot.modeShortLabelFa}`
                            : hasDaylight && daylightSnapshot
                              ? ` · ${daylightSnapshot.modeShortLabelFa}`
                              : hasSatellites
                                ? ' + اقماری'
                                : ''}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-center gap-2 text-[10px] font-bold text-slate-200 tabular-nums">
            <span className={snapshot.isCriticalStability ? 'text-amber-300' : 'text-emerald-300'}>
              پایداری {snapshot.aetherStabilityPercent.toLocaleString('fa-IR')}٪
            </span>
            {hasWaterParticles && waterParticlesSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    waterParticlesSnapshot.synergyTier === 'decuple'
                      ? 'text-amber-300'
                      : waterParticlesSnapshot.isCriticalNozzle
                        ? 'text-rose-300'
                        : 'text-cyan-200'
                  }
                >
                  {waterParticlesSnapshot.synergyTier === 'decuple'
                    ? 'موج دوم کامل · ده‌گانه'
                    : `نازل ${waterParticlesSnapshot.nozzleClarityPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasSkyBridges && skyBridgesSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    skyBridgesSnapshot.synergyTier === 'nonuple'
                      ? 'text-amber-300'
                      : skyBridgesSnapshot.isCriticalTension
                        ? 'text-rose-300'
                        : 'text-teal-200'
                  }
                >
                  {skyBridgesSnapshot.synergyTier === 'nonuple'
                    ? 'هم‌افزایی نه‌گانه'
                    : `کشش ${skyBridgesSnapshot.cableTensionPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasArchedBridges && archedBridgesSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    archedBridgesSnapshot.synergyTier === 'octuple'
                      ? 'text-amber-300'
                      : archedBridgesSnapshot.isCriticalMasonry
                        ? 'text-rose-300'
                        : 'text-amber-200'
                  }
                >
                  {archedBridgesSnapshot.synergyTier === 'octuple'
                    ? 'هم‌افزایی هشت‌گانه'
                    : `مصالح ${archedBridgesSnapshot.masonryIntegrityPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasWaterShader && stylizedWaterSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    stylizedWaterSnapshot.synergyTier === 'septuple'
                      ? 'text-amber-300'
                      : stylizedWaterSnapshot.isCriticalClarity
                        ? 'text-rose-300'
                        : 'text-sky-200'
                  }
                >
                  {stylizedWaterSnapshot.synergyTier === 'septuple'
                    ? 'هم‌افزایی هفت‌گانه'
                    : `شفافیت سطح ${stylizedWaterSnapshot.surfaceClarityPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasCentralCanal && centralCanalSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    centralCanalSnapshot.synergyTier === 'sextuple'
                      ? 'text-amber-300'
                      : centralCanalSnapshot.isCriticalSeal
                        ? 'text-rose-300'
                        : 'text-cyan-200'
                  }
                >
                  {centralCanalSnapshot.synergyTier === 'sextuple'
                    ? 'هم‌افزایی شش‌گانه'
                    : `بندکشی ${centralCanalSnapshot.stoneSealPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasOrbitalCamera && orbitalCameraSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    orbitalCameraSnapshot.synergyTier === 'quintuple'
                      ? 'text-amber-300'
                      : orbitalCameraSnapshot.isCriticalCalibration
                        ? 'text-rose-300'
                        : 'text-teal-200'
                  }
                >
                  {orbitalCameraSnapshot.synergyTier === 'quintuple'
                    ? 'هم‌افزایی پنج‌گانه'
                    : `دقت ${orbitalCameraSnapshot.lensCalibrationPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasClouds && cloudsSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    cloudsSnapshot.synergyTier === 'quadruple'
                      ? 'text-amber-300'
                      : cloudsSnapshot.isCriticalHarmony
                        ? 'text-rose-300'
                        : 'text-sky-200'
                  }
                >
                  {cloudsSnapshot.synergyTier === 'quadruple'
                    ? 'هم‌افزایی چهارگانه'
                    : `افق ${cloudsSnapshot.cloudHarmonyPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasDaylight && daylightSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    daylightSnapshot.synergyTier === 'full'
                      ? 'text-amber-300'
                      : daylightSnapshot.isCriticalClarity
                        ? 'text-rose-300'
                        : 'text-sky-200'
                  }
                >
                  {daylightSnapshot.synergyTier === 'full'
                    ? 'هم‌افزایی سه‌گانه'
                    : `شفافیت ${daylightSnapshot.mirrorClarityPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : hasSatellites && satelliteSnapshot ? (
              <>
                <span className="text-slate-500">·</span>
                <span className={satelliteSnapshot.synergyActive ? 'text-amber-300' : 'text-teal-300'}>
                  {satelliteSnapshot.synergyActive
                    ? 'هم‌افزایی فعال'
                    : `مهار ${satelliteSnapshot.tetherIntegrityPercent.toLocaleString('fa-IR')}٪`}
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-500">·</span>
                <span className="text-cyan-200">{activeBonusSummaryFa}</span>
              </>
            )}
          </div>
        </button>
      </WorldHtml>
    </group>
  );
};
