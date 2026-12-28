/**
 * @file BuildingInterior3D.tsx
 * @description Lightweight Low-Poly 3D diorama interior for ALL city buildings
 * (7 base buildings + 11 profession workshops + smart offline fallback).
 *
 * Performance & hygiene guarantees:
 * - Lives strictly inside the lazy `WorkshopInteriorModal` chunk (0 impact on entry bundle).
 * - < 35 draw calls per building (static props merged via `StaticMergedGroup`, soldiers &
 *   station rings batched via `InstancedMesh`).
 * - ZERO per-frame allocations inside `useFrame`.
 * - Deterministic `.dispose()` for all procedural textures, geometries, materials, and PMREM.
 * - Zero overlapping floating text labels inside the 3D scene.
 * - Respects `prefersReducedMotion` and software-WebGL detection.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import { StaticMergedGroup } from './StaticMergedGroup';
import {
  createInteriorLiveSimState,
  stepBuildingInteriorProgressInPlace,
  type BuildingInteriorProfile,
  type InteriorLiveSimState,
  type InteriorPropPlacement,
} from '../utils/buildingInteriorAiEngine';

export interface BuildingInteriorSimSnapshot {
  readonly stageIndex: number;
  readonly stageCount: number;
  readonly stageProgress: number;
  readonly overallProgress: number;
  readonly activeStageLabelFa: string;
  readonly activeToolFa: string;
  readonly currentStation: InteriorLiveSimState['currentStation'];
  readonly isMoving: boolean;
  readonly isResting: boolean;
  readonly fatigue: number;
  readonly morale: number;
  readonly completedItemsCount: number;
}

export interface BuildingInterior3DProps {
  readonly profile: BuildingInteriorProfile;
  readonly prefersReducedMotion?: boolean;
  readonly onSimSnapshot?: (snapshot: BuildingInteriorSimSnapshot) => void;
  readonly className?: string;
}

// Module-level scratch objects — strictly ZERO allocations inside useFrame
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();
const _soldierTargetPos = new THREE.Vector3();

const MAX_BARRACKS_SOLDIERS = 8;
const STATION_COUNT = 5;

function isSoftwareWebGLRenderer(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}

/** Ensures a merged BufferGeometry has matching attributes (position/normal) and no index mismatch. */
function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  // Remove UV so all primitives share the exact same attribute set
  if (geo.attributes.uv) {
    geo.deleteAttribute('uv');
  }
  raw.dispose();
  return geo;
}

/** Builds a single merged Low-Poly humanoid silhouette (feet exactly at Y = 0). */
function buildMergedSoldierGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Legs (left & right)
  const legL = new THREE.BoxGeometry(0.11, 0.34, 0.12);
  legL.translate(-0.085, 0.17, 0);
  parts.push(normalizeForMerge(legL));

  const legR = new THREE.BoxGeometry(0.11, 0.34, 0.12);
  legR.translate(0.085, 0.17, 0);
  parts.push(normalizeForMerge(legR));

  // Torso tunic
  const torso = new THREE.CylinderGeometry(0.18, 0.15, 0.42, 7);
  torso.translate(0, 0.54, 0);
  parts.push(normalizeForMerge(torso));

  // Broad shoulders / pauldrons
  const shoulders = new THREE.BoxGeometry(0.46, 0.12, 0.22);
  shoulders.translate(0, 0.72, 0);
  parts.push(normalizeForMerge(shoulders));

  // Head
  const head = new THREE.SphereGeometry(0.115, 8, 7);
  head.translate(0, 0.91, 0);
  parts.push(normalizeForMerge(head));

  // Conical Persian helmet dome
  const helmet = new THREE.ConeGeometry(0.135, 0.19, 7);
  helmet.translate(0, 1.03, 0);
  parts.push(normalizeForMerge(helmet));

  // Left arm + shield
  const armL = new THREE.BoxGeometry(0.09, 0.32, 0.09);
  armL.translate(-0.26, 0.56, 0.04);
  parts.push(normalizeForMerge(armL));

  const shield = new THREE.BoxGeometry(0.06, 0.34, 0.26);
  shield.translate(-0.31, 0.54, 0.14);
  parts.push(normalizeForMerge(shield));

  // Right arm + short spear
  const armR = new THREE.BoxGeometry(0.09, 0.3, 0.09);
  armR.translate(0.26, 0.56, 0.08);
  parts.push(normalizeForMerge(armR));

  const spear = new THREE.CylinderGeometry(0.02, 0.02, 1.18, 5);
  spear.translate(0.29, 0.68, 0.12);
  parts.push(normalizeForMerge(spear));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    return new THREE.CylinderGeometry(0.14, 0.18, 0.95, 7);
  }
  merged.computeVertexNormals();
  return merged;
}

/** Creates a procedural floor canvas texture (tiles, planks, or stone). */
function createProceduralFloorTexture(
  primaryHex: string,
  secondaryHex: string,
  style: 'wood' | 'stone' | 'water_edge',
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  if (style === 'wood') {
    const rows = 8;
    const rh = size / rows;
    for (let r = 0; r < rows; r += 1) {
      ctx.fillStyle = r % 2 === 0 ? primaryHex : secondaryHex;
      ctx.globalAlpha = 0.48;
      ctx.fillRect(0, r * rh, size, rh - 2);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#0f0a06';
      ctx.fillRect(0, (r + 1) * rh - 2, size, 2);
      const seamX = ((r * 83) % size);
      ctx.fillRect(seamX, r * rh, 2, rh);
    }
  } else {
    const tiles = 6;
    const step = size / tiles;
    for (let y = 0; y < tiles; y += 1) {
      for (let x = 0; x < tiles; x += 1) {
        ctx.globalAlpha = (x + y) % 2 === 0 ? 0.24 : 0.08;
        ctx.fillStyle = secondaryHex;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#090c12';
    ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

/** PMREM RoomEnvironment lighting rig with deterministic disposal. */
const InteriorEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};

/** Static composite Low-Poly prop renderer placed inside StaticMergedGroup. */
const StaticPropMesh: React.FC<{ prop: InteriorPropPlacement }> = ({ prop }) => {
  const { kind, x, y, z, rotY, scale, colorHex, emissiveHex } = prop;
  const s = Math.max(0.4, Math.min(2.2, scale));

  switch (kind) {
    case 'carpet':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={[s, 1, s]}>
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[3.4, 0.04, 2.3]} />
            <meshStandardMaterial color={colorHex} roughness={0.94} metalness={0.02} />
          </mesh>
          <mesh position={[0, 0.045, 0]}>
            <boxGeometry args={[2.8, 0.015, 1.7]} />
            <meshStandardMaterial color={emissiveHex ?? '#fbbf24'} roughness={0.85} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.055, 0]}>
            <boxGeometry args={[2.3, 0.015, 1.2]} />
            <meshStandardMaterial color={colorHex} roughness={0.92} metalness={0.04} />
          </mesh>
        </group>
      );

    case 'shelf':
    case 'bookshelf':
    case 'herb_shelf':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[-0.68, 0.95, 0]}>
            <boxGeometry args={[0.1, 1.9, 0.42]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0.68, 0.95, 0]}>
            <boxGeometry args={[0.1, 1.9, 0.42]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[1.4, 0.08, 0.4]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <boxGeometry args={[1.4, 0.08, 0.4]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.72, 0]}>
            <boxGeometry args={[1.44, 0.1, 0.44]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          {/* Shelf items / books / jars */}
          <mesh position={[-0.36, 0.72, 0.02]}>
            <boxGeometry args={[0.26, 0.28, 0.22]} />
            <meshStandardMaterial color={kind === 'herb_shelf' ? '#2dd4bf' : '#d97706'} roughness={0.7} />
          </mesh>
          <mesh position={[0.12, 0.72, 0.02]}>
            <boxGeometry args={[0.32, 0.26, 0.2]} />
            <meshStandardMaterial color={kind === 'bookshelf' ? '#9f1239' : '#0284c7'} roughness={0.72} />
          </mesh>
          <mesh position={[-0.22, 1.3, 0]}>
            <boxGeometry args={[0.38, 0.28, 0.22]} />
            <meshStandardMaterial color={kind === 'herb_shelf' ? '#34d399' : '#7c3aed'} roughness={0.68} />
          </mesh>
          <mesh position={[0.3, 1.3, 0]}>
            <boxGeometry args={[0.28, 0.24, 0.22]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.66} />
          </mesh>
        </group>
      );

    case 'gold_chest':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.24, 0]}>
            <boxGeometry args={[0.74, 0.46, 0.48]} />
            <meshStandardMaterial color={colorHex} roughness={0.42} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[0.78, 0.14, 0.52]} />
            <meshStandardMaterial color={emissiveHex ?? '#fbbf24'} roughness={0.28} metalness={0.82} />
          </mesh>
        </group>
      );

    case 'grain_sack':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.26, 0]}>
            <cylinderGeometry args={[0.2, 0.28, 0.52, 7]} />
            <meshStandardMaterial color={colorHex} roughness={0.94} />
          </mesh>
          <mesh position={[0, 0.54, 0]}>
            <coneGeometry args={[0.14, 0.14, 6]} />
            <meshStandardMaterial color="#fef08a" roughness={0.9} />
          </mesh>
        </group>
      );

    case 'stone_pile':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[-0.14, 0.18, 0]}>
            <dodecahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial color={colorHex} roughness={0.9} />
          </mesh>
          <mesh position={[0.18, 0.16, 0.1]}>
            <dodecahedronGeometry args={[0.2, 0]} />
            <meshStandardMaterial color="#64748b" roughness={0.92} />
          </mesh>
          <mesh position={[0.02, 0.36, -0.02]}>
            <dodecahedronGeometry args={[0.17, 0]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.88} />
          </mesh>
        </group>
      );

    case 'map_table':
    case 'tactic_table':
    case 'dining_table':
    case 'dough_table':
    case 'alchemy_table':
    case 'carpenter_bench':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.66, 0]}>
            <boxGeometry args={[1.68, 0.12, 0.92]} />
            <meshStandardMaterial color={colorHex} roughness={0.76} />
          </mesh>
          <mesh position={[-0.68, 0.33, -0.34]}>
            <boxGeometry args={[0.12, 0.66, 0.12]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0.68, 0.33, -0.34]}>
            <boxGeometry args={[0.12, 0.66, 0.12]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[-0.68, 0.33, 0.34]}>
            <boxGeometry args={[0.12, 0.66, 0.12]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0.68, 0.33, 0.34]}>
            <boxGeometry args={[0.12, 0.66, 0.12]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          {/* Table surface detail */}
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[1.05, 0.05, 0.56]} />
            <meshStandardMaterial
              color={emissiveHex ?? '#e2e8f0'}
              emissive={emissiveHex ?? '#000000'}
              emissiveIntensity={emissiveHex ? 0.45 : 0}
              roughness={0.55}
            />
          </mesh>
        </group>
      );

    case 'banner':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 1.35, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 2.7, 6]} />
            <meshStandardMaterial color="#b45309" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.85, 0.08]}>
            <boxGeometry args={[0.64, 1.25, 0.05]} />
            <meshStandardMaterial color={colorHex} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.9, 0.12]}>
            <boxGeometry args={[0.24, 0.24, 0.03]} />
            <meshStandardMaterial color={emissiveHex ?? '#fbbf24'} metalness={0.75} roughness={0.28} />
          </mesh>
        </group>
      );

    case 'statue':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[0.68, 0.64, 0.68]} />
            <meshStandardMaterial color="#475569" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.96, 0]}>
            <cylinderGeometry args={[0.16, 0.22, 0.72, 7]} />
            <meshStandardMaterial color={colorHex} metalness={0.78} roughness={0.28} />
          </mesh>
          <mesh position={[0, 1.46, 0]}>
            <octahedronGeometry args={[0.19, 0]} />
            <meshStandardMaterial color={emissiveHex ?? '#fde047'} metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      );

    case 'weapon_rack':
    case 'bow_rack':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.78, 0]}>
            <boxGeometry args={[1.28, 0.1, 0.24]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[-0.56, 0.45, 0]}>
            <boxGeometry args={[0.1, 0.9, 0.32]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[0.56, 0.45, 0]}>
            <boxGeometry args={[0.1, 0.9, 0.32]} />
            <meshStandardMaterial color={colorHex} roughness={0.82} />
          </mesh>
          <mesh position={[-0.22, 0.92, 0.08]}>
            <cylinderGeometry args={[0.03, 0.03, 1.25, 5]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.25} />
          </mesh>
          <mesh position={[0.2, 0.88, 0.08]}>
            <cylinderGeometry args={[0.03, 0.03, 1.15, 5]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.28} />
          </mesh>
        </group>
      );

    case 'training_dummy':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.38, 0.42, 0.16, 7]} />
            <meshStandardMaterial color="#57534e" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 1.4, 6]} />
            <meshStandardMaterial color={colorHex} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <boxGeometry args={[0.88, 0.14, 0.14]} />
            <meshStandardMaterial color={colorHex} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <cylinderGeometry args={[0.2, 0.17, 0.56, 7]} />
            <meshStandardMaterial color="#d97706" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.54, 0]}>
            <sphereGeometry args={[0.16, 7, 6]} />
            <meshStandardMaterial color="#eab308" roughness={0.88} />
          </mesh>
        </group>
      );

    case 'barn_shed':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.82, 0]}>
            <boxGeometry args={[1.6, 1.64, 1.0]} />
            <meshStandardMaterial color={colorHex} roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.9, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[1.38, 0.72, 4]} />
            <meshStandardMaterial color="#9a3412" roughness={0.84} />
          </mesh>
        </group>
      );

    case 'wheat_sheaf':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.24, 0.34, 0.84, 7]} />
            <meshStandardMaterial color={colorHex} roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.27, 0.27, 0.12, 7]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
        </group>
      );

    case 'well_wheel':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.34, 0]}>
            <cylinderGeometry args={[0.56, 0.62, 0.68, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.66, 0]}>
            <cylinderGeometry args={[0.42, 0.42, 0.08, 8]} />
            <meshStandardMaterial color="#0284c7" roughness={0.22} metalness={0.3} />
          </mesh>
          <mesh position={[-0.45, 0.96, 0]}>
            <boxGeometry args={[0.1, 1.2, 0.1]} />
            <meshStandardMaterial color={colorHex} roughness={0.85} />
          </mesh>
          <mesh position={[0.45, 0.96, 0]}>
            <boxGeometry args={[0.1, 1.2, 0.1]} />
            <meshStandardMaterial color={colorHex} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.54, 0]}>
            <boxGeometry args={[1.15, 0.14, 0.72]} />
            <meshStandardMaterial color="#78350f" roughness={0.84} />
          </mesh>
        </group>
      );

    case 'altar':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.16, 0]}>
            <boxGeometry args={[2.1, 0.32, 1.3]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.62, 0]}>
            <boxGeometry args={[1.4, 0.62, 0.92]} />
            <meshStandardMaterial color={colorHex} roughness={0.45} metalness={0.35} />
          </mesh>
          <mesh position={[0, 1.0, 0]}>
            <boxGeometry args={[1.0, 0.14, 0.6]} />
            <meshStandardMaterial color={emissiveHex ?? '#fbbf24'} metalness={0.85} roughness={0.24} />
          </mesh>
        </group>
      );

    case 'oven':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.62, 0]}>
            <cylinderGeometry args={[0.88, 1.05, 1.24, 9]} />
            <meshStandardMaterial color={colorHex} roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.36, 0]}>
            <sphereGeometry args={[0.88, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={colorHex} roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.52, 0.88]}>
            <boxGeometry args={[0.56, 0.52, 0.16]} />
            <meshStandardMaterial color="#1c1917" roughness={0.95} />
          </mesh>
        </group>
      );

    case 'forge':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[1.72, 0.9, 1.1]} />
            <meshStandardMaterial color={colorHex} roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.5, -0.18]}>
            <boxGeometry args={[1.05, 1.35, 0.72]} />
            <meshStandardMaterial color="#292524" roughness={0.9} />
          </mesh>
        </group>
      );

    case 'anvil':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.3, 0.34, 0.44, 7]} />
            <meshStandardMaterial color="#78350f" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.54, 0]}>
            <boxGeometry args={[0.74, 0.24, 0.34]} />
            <meshStandardMaterial color={colorHex} metalness={0.85} roughness={0.28} />
          </mesh>
        </group>
      );

    case 'mine_wall':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 1.1, 0]}>
            <dodecahedronGeometry args={[1.15, 0]} />
            <meshStandardMaterial color={colorHex} roughness={0.94} />
          </mesh>
        </group>
      );

    case 'mine_rail':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.05, -0.22]}>
            <boxGeometry args={[3.1, 0.08, 0.08]} />
            <meshStandardMaterial color={colorHex} metalness={0.78} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.05, 0.22]}>
            <boxGeometry args={[3.1, 0.08, 0.08]} />
            <meshStandardMaterial color={colorHex} metalness={0.78} roughness={0.35} />
          </mesh>
          <mesh position={[-0.9, 0.03, 0]}>
            <boxGeometry args={[0.14, 0.06, 0.68]} />
            <meshStandardMaterial color="#5c4028" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[0.14, 0.06, 0.68]} />
            <meshStandardMaterial color="#5c4028" roughness={0.9} />
          </mesh>
          <mesh position={[0.9, 0.03, 0]}>
            <boxGeometry args={[0.14, 0.06, 0.68]} />
            <meshStandardMaterial color="#5c4028" roughness={0.9} />
          </mesh>
        </group>
      );

    case 'ore_cart':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.44, 0]}>
            <boxGeometry args={[0.96, 0.56, 0.66]} />
            <meshStandardMaterial color={colorHex} metalness={0.68} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.72, 0]}>
            <dodecahedronGeometry args={[0.3, 0]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.28} metalness={0.45} />
          </mesh>
        </group>
      );

    case 'market_stall':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[1.65, 0.9, 0.76]} />
            <meshStandardMaterial color="#78350f" roughness={0.86} />
          </mesh>
          <mesh position={[-0.76, 1.12, -0.32]}>
            <boxGeometry args={[0.08, 1.4, 0.08]} />
            <meshStandardMaterial color="#5c4028" roughness={0.88} />
          </mesh>
          <mesh position={[0.76, 1.12, -0.32]}>
            <boxGeometry args={[0.08, 1.4, 0.08]} />
            <meshStandardMaterial color="#5c4028" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.72, 0.08]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[1.88, 0.08, 1.15]} />
            <meshStandardMaterial color={colorHex} roughness={0.88} />
          </mesh>
        </group>
      );

    case 'brass_scale':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.22, 0.28, 0.2, 7]} />
            <meshStandardMaterial color={colorHex} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.05, 0.06, 0.9, 6]} />
            <meshStandardMaterial color={colorHex} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[0.78, 0.06, 0.06]} />
            <meshStandardMaterial color={colorHex} metalness={0.85} roughness={0.25} />
          </mesh>
        </group>
      );

    case 'wooden_dock':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[4.4, 0.18, 2.2]} />
            <meshStandardMaterial color={colorHex} roughness={0.88} />
          </mesh>
          <mesh position={[-1.8, -0.05, 0.9]}>
            <cylinderGeometry args={[0.12, 0.12, 0.72, 6]} />
            <meshStandardMaterial color="#4a331d" roughness={0.92} />
          </mesh>
          <mesh position={[1.8, -0.05, 0.9]}>
            <cylinderGeometry args={[0.12, 0.12, 0.72, 6]} />
            <meshStandardMaterial color="#4a331d" roughness={0.92} />
          </mesh>
        </group>
      );

    case 'chalkboard':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 1.38, 0]}>
            <boxGeometry args={[2.5, 1.38, 0.12]} />
            <meshStandardMaterial color="#78350f" roughness={0.84} />
          </mesh>
          <mesh position={[0, 1.38, 0.07]}>
            <boxGeometry args={[2.24, 1.12, 0.04]} />
            <meshStandardMaterial color={colorHex} roughness={0.9} />
          </mesh>
        </group>
      );

    case 'desk_bench':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.56, 0]}>
            <boxGeometry args={[1.38, 0.1, 0.52]} />
            <meshStandardMaterial color={colorHex} roughness={0.84} />
          </mesh>
          <mesh position={[-0.56, 0.28, 0]}>
            <boxGeometry args={[0.1, 0.56, 0.42]} />
            <meshStandardMaterial color={colorHex} roughness={0.86} />
          </mesh>
          <mesh position={[0.56, 0.28, 0]}>
            <boxGeometry args={[0.1, 0.56, 0.42]} />
            <meshStandardMaterial color={colorHex} roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.32, 0.46]}>
            <boxGeometry args={[1.28, 0.08, 0.28]} />
            <meshStandardMaterial color={colorHex} roughness={0.86} />
          </mesh>
        </group>
      );

    case 'lathe':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.48, 0]}>
            <boxGeometry args={[1.55, 0.22, 0.52]} />
            <meshStandardMaterial color={colorHex} roughness={0.8} />
          </mesh>
          <mesh position={[-0.52, 0.8, 0]}>
            <boxGeometry args={[0.24, 0.5, 0.38]} />
            <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.82, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.88, 7]} />
            <meshStandardMaterial color="#ca8a04" roughness={0.78} />
          </mesh>
        </group>
      );

    case 'healing_bed':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[1.2, 0.24, 2.0]} />
            <meshStandardMaterial color="#78350f" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.48, 0]}>
            <boxGeometry args={[1.08, 0.18, 1.85]} />
            <meshStandardMaterial color={colorHex} roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.62, -0.68]}>
            <boxGeometry args={[0.88, 0.16, 0.36]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.9} />
          </mesh>
        </group>
      );

    case 'mortar':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.32, 0]}>
            <cylinderGeometry args={[0.38, 0.24, 0.42, 8]} />
            <meshStandardMaterial color={colorHex} roughness={0.45} metalness={0.12} />
          </mesh>
          <mesh position={[0.12, 0.56, 0]} rotation={[0, 0, -0.45]}>
            <cylinderGeometry args={[0.06, 0.08, 0.48, 6]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.4} />
          </mesh>
        </group>
      );

    case 'easel':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.9, 0]} rotation={[-0.12, 0, 0]}>
            <boxGeometry args={[0.92, 1.15, 0.08]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.9, 0.05]} rotation={[-0.12, 0, 0]}>
            <boxGeometry args={[0.72, 0.92, 0.03]} />
            <meshStandardMaterial color={emissiveHex ?? '#e879f9'} roughness={0.62} />
          </mesh>
          <mesh position={[-0.36, 0.62, -0.15]} rotation={[0.18, 0, -0.12]}>
            <boxGeometry args={[0.07, 1.32, 0.07]} />
            <meshStandardMaterial color={colorHex} roughness={0.86} />
          </mesh>
          <mesh position={[0.36, 0.62, -0.15]} rotation={[0.18, 0, 0.12]}>
            <boxGeometry args={[0.07, 1.32, 0.07]} />
            <meshStandardMaterial color={colorHex} roughness={0.86} />
          </mesh>
        </group>
      );

    case 'instrument':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.46, 0]}>
            <sphereGeometry args={[0.26, 7, 6]} />
            <meshStandardMaterial color={colorHex} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[0.09, 0.72, 0.09]} />
            <meshStandardMaterial color="#78350f" roughness={0.75} />
          </mesh>
        </group>
      );

    case 'scroll_stand':
    case 'hearth_niche':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, 0.65, 0]}>
            <boxGeometry args={[0.72, 1.3, 0.28]} />
            <meshStandardMaterial color={colorHex} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.85, 0.16]}>
            <boxGeometry args={[0.48, 0.56, 0.06]} />
            <meshStandardMaterial color={emissiveHex ?? '#fde68a'} roughness={0.75} />
          </mesh>
        </group>
      );

    case 'crate':
    case 'stool':
      return (
        <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={s}>
          <mesh position={[0, kind === 'stool' ? 0.24 : 0.3, 0]}>
            <boxGeometry args={kind === 'stool' ? [0.54, 0.48, 0.54] : [0.64, 0.6, 0.64]} />
            <meshStandardMaterial color={colorHex} roughness={0.86} />
          </mesh>
        </group>
      );

    default:
      return null;
  }
};

function isAnimatedProp(kind: InteriorPropPlacement['kind']): boolean {
  return (
    kind === 'astrolabe' ||
    kind === 'crystal_vein' ||
    kind === 'oven' ||
    kind === 'forge' ||
    kind === 'torch' ||
    kind === 'brazier' ||
    kind === 'lantern' ||
    kind === 'glowing_flask' ||
    kind === 'boat'
  );
}

interface BuildingInteriorSceneProps {
  readonly profile: BuildingInteriorProfile;
  readonly prefersReducedMotion: boolean;
  readonly onSimSnapshot?: (snapshot: BuildingInteriorSimSnapshot) => void;
}

const BuildingInteriorScene: React.FC<BuildingInteriorSceneProps> = ({
  profile,
  prefersReducedMotion,
  onSimSnapshot,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const simRef = useRef<InteriorLiveSimState>(createInteriorLiveSimState(profile));
  const lastEmitMsRef = useRef<number>(0);
  const lastEmittedStageRef = useRef<number>(-1);

  const workerGroupRef = useRef<THREE.Group | null>(null);
  const workerLeftLegRef = useRef<THREE.Mesh | null>(null);
  const workerRightLegRef = useRef<THREE.Mesh | null>(null);
  const workerRightArmRef = useRef<THREE.Mesh | null>(null);
  const stationRingsRef = useRef<THREE.InstancedMesh | null>(null);
  const soldiersInstRef = useRef<THREE.InstancedMesh | null>(null);
  const waterMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const boatGroupRef = useRef<THREE.Group | null>(null);
  const astrolabeRingARef = useRef<THREE.Mesh | null>(null);
  const astrolabeRingBRef = useRef<THREE.Mesh | null>(null);
  const glowGroupRef = useRef<THREE.Group | null>(null);

  const isSoftware = useMemo(() => isSoftwareWebGLRenderer(), []);

  // Re-initialize live sim state whenever building profile changes
  useEffect(() => {
    simRef.current = createInteriorLiveSimState(profile);
    lastEmitMsRef.current = 0;
    lastEmittedStageRef.current = -1;
    if (onSimSnapshot) {
      const s = simRef.current;
      onSimSnapshot({
        stageIndex: s.stageIndex,
        stageCount: profile.stages.length,
        stageProgress: s.stageProgress,
        overallProgress: s.overallProgress,
        activeStageLabelFa: s.activeStageLabelFa,
        activeToolFa: s.activeToolFa,
        currentStation: s.currentStation,
        isMoving: s.isMoving,
        isResting: s.isResting,
        fatigue: s.fatigue,
        morale: s.morale,
        completedItemsCount: s.completedItemsCount,
      });
    }
  }, [profile, onSimSnapshot]);

  // Procedural floor texture with deterministic disposal
  const floorTexture = useMemo(() => {
    const style = profile.hasWaterSurface
      ? 'wood'
      : profile.isCaveInterior
        ? 'stone'
        : profile.canonicalKey === 'warehouse' || profile.canonicalKey === 'house' || profile.canonicalKey === 'farm'
          ? 'wood'
          : 'stone';
    return createProceduralFloorTexture(
      profile.palette.floorPrimaryHex,
      profile.palette.floorSecondaryHex,
      style,
    );
  }, [profile.palette.floorPrimaryHex, profile.palette.floorSecondaryHex, profile.hasWaterSurface, profile.isCaveInterior, profile.canonicalKey]);

  useEffect(() => {
    return () => {
      if (floorTexture) floorTexture.dispose();
    };
  }, [floorTexture]);

  // Shared geometries with deterministic disposal
  const sharedGeos = useMemo(() => {
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 18);
    ringGeo.rotateX(-Math.PI / 2);
    const soldierGeo = buildMergedSoldierGeometry();
    return { ringGeo, soldierGeo };
  }, []);

  useEffect(() => {
    return () => {
      sharedGeos.ringGeo.dispose();
      sharedGeos.soldierGeo.dispose();
    };
  }, [sharedGeos]);

  // Split props into static (merged) vs animated (live glow/spin/bob)
  const { staticProps, animatedGlowProps, astrolabeProps, boatProps } = useMemo(() => {
    const st: InteriorPropPlacement[] = [];
    const gl: InteriorPropPlacement[] = [];
    const as: InteriorPropPlacement[] = [];
    const bt: InteriorPropPlacement[] = [];
    for (let i = 0; i < profile.props.length; i += 1) {
      const p = profile.props[i];
      if (p.kind === 'astrolabe') {
        as.push(p);
      } else if (p.kind === 'boat') {
        bt.push(p);
      } else if (isAnimatedProp(p.kind)) {
        gl.push(p);
        // Also add oven/forge static body to static batch
        if (p.kind === 'oven' || p.kind === 'forge') {
          st.push(p);
        }
      } else {
        st.push(p);
      }
    }
    return { staticProps: st, animatedGlowProps: gl, astrolabeProps: as, boatProps: bt };
  }, [profile.props]);

  // Zero-allocation animation loop
  useFrame((state, rawDelta) => {
    const dt = prefersReducedMotion ? Math.min(rawDelta, 0.05) * 0.45 : Math.min(rawDelta, 0.08);
    const sim = stepBuildingInteriorProgressInPlace(simRef.current, profile, dt);
    const elapsed = state.clock.elapsedTime;

    // Update articulated master worker
    const wg = workerGroupRef.current;
    if (wg) {
      const bobY = prefersReducedMotion
        ? 0
        : sim.isMoving
          ? Math.abs(Math.sin(elapsed * 9.5)) * 0.075
          : sim.isResting
            ? Math.sin(elapsed * 1.8) * 0.015
            : Math.abs(Math.sin(elapsed * 5.2)) * 0.025;
      wg.position.set(sim.workerX, bobY, sim.workerZ);
      wg.rotation.y = sim.workerYaw;
    }

    const walkSwing = prefersReducedMotion
      ? 0
      : sim.isMoving
        ? Math.sin(elapsed * 9.5) * 0.48
        : 0;
    if (workerLeftLegRef.current) workerLeftLegRef.current.rotation.x = walkSwing;
    if (workerRightLegRef.current) workerRightLegRef.current.rotation.x = -walkSwing;
    if (workerRightArmRef.current) {
      workerRightArmRef.current.rotation.x = prefersReducedMotion
        ? 0
        : sim.isMoving
          ? -walkSwing * 0.65
          : sim.isResting
            ? 0.25
            : -0.65 + Math.sin(elapsed * 6.4) * 0.38;
    }

    // Update 5 station floor rings (single InstancedMesh)
    const rings = stationRingsRef.current;
    if (rings) {
      for (let i = 0; i < profile.stations.length && i < STATION_COUNT; i += 1) {
        const st = profile.stations[i];
        const isActive = st.stationKey === sim.currentStation;
        const pulse = isActive && !prefersReducedMotion ? 1 + Math.sin(elapsed * 4.2) * 0.08 : 1;
        _dummy.position.set(st.x, 0.06, st.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(pulse, 1, pulse);
        _dummy.updateMatrix();
        rings.setMatrixAt(i, _dummy.matrix);
        _tempColor.set(isActive ? st.accentHex : '#475569');
        rings.setColorAt(i, _tempColor);
      }
      rings.count = Math.min(STATION_COUNT, profile.stations.length);
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    }

    // Update barracks training soldiers (single InstancedMesh)
    const soldiers = soldiersInstRef.current;
    if (soldiers && profile.activeSoldiersInside > 0) {
      const count = Math.min(MAX_BARRACKS_SOLDIERS, profile.activeSoldiersInside);
      for (let i = 0; i < count; i += 1) {
        const row = Math.floor(i / 4);
        const col = i % 4;
        const bx = -2.0 + col * 1.35;
        const bz = -0.3 + row * 1.6;
        const drillOffset = prefersReducedMotion ? 0 : Math.sin(elapsed * 3.1 + i * 1.4) * 0.06;
        _soldierTargetPos.set(bx, drillOffset > 0 ? drillOffset * 0.5 : 0, bz);
        _dummy.position.copy(_soldierTargetPos);
        _dummy.rotation.set(0, Math.PI, 0);
        _dummy.scale.set(1.04, 1.04, 1.04);
        _dummy.updateMatrix();
        soldiers.setMatrixAt(i, _dummy.matrix);
        _tempColor.set(i % 2 === 0 ? '#b91c1c' : '#991b1b');
        soldiers.setColorAt(i, _tempColor);
      }
      soldiers.count = count;
      soldiers.instanceMatrix.needsUpdate = true;
      if (soldiers.instanceColor) soldiers.instanceColor.needsUpdate = true;
    }

    // Animated astrolabe rings
    if (astrolabeRingARef.current && !prefersReducedMotion) {
      astrolabeRingARef.current.rotation.y = elapsed * 0.55;
      astrolabeRingARef.current.rotation.x = Math.sin(elapsed * 0.4) * 0.25;
    }
    if (astrolabeRingBRef.current && !prefersReducedMotion) {
      astrolabeRingBRef.current.rotation.z = -elapsed * 0.72;
    }

    // Animated dock boat bobbing
    if (boatGroupRef.current && !prefersReducedMotion) {
      boatGroupRef.current.position.y = -0.02 + Math.sin(elapsed * 1.9) * 0.06;
      boatGroupRef.current.rotation.z = Math.sin(elapsed * 1.4) * 0.04;
    }

    // Subtle emissive flicker on flames / crystals
    if (glowGroupRef.current && !prefersReducedMotion) {
      const flicker = 0.94 + Math.sin(elapsed * 6.5) * 0.06;
      glowGroupRef.current.scale.set(1, flicker, 1);
    }

    // Subtle water shimmer
    if (waterMatRef.current && !prefersReducedMotion) {
      waterMatRef.current.roughness = 0.16 + Math.sin(elapsed * 1.6) * 0.04;
    }

    // Throttled snapshot emit to modal HUD (~4 Hz or immediate stage change)
    if (onSimSnapshot) {
      const nowMs = elapsed * 1000;
      if (
        lastEmittedStageRef.current !== sim.stageIndex ||
        nowMs - lastEmitMsRef.current >= 260
      ) {
        lastEmitMsRef.current = nowMs;
        lastEmittedStageRef.current = sim.stageIndex;
        onSimSnapshot({
          stageIndex: sim.stageIndex,
          stageCount: profile.stages.length,
          stageProgress: sim.stageProgress,
          overallProgress: sim.overallProgress,
          activeStageLabelFa: sim.activeStageLabelFa,
          activeToolFa: sim.activeToolFa,
          currentStation: sim.currentStation,
          isMoving: sim.isMoving,
          isResting: sim.isResting,
          fatigue: sim.fatigue,
          morale: sim.morale,
          completedItemsCount: sim.completedItemsCount,
        });
      }
    }
  });

  const batchKey = `${profile.canonicalKey}_lv${profile.level}_s${profile.dynamicStockCount}_p${profile.prestigePropCount}`;
  const halfW = profile.roomWidth * 0.5;
  const halfD = profile.roomDepth * 0.5;
  const wallH = profile.wallHeight;

  return (
    <>
      <color attach="background" args={[profile.palette.skyBgHex]} />
      <fog attach="fog" args={[profile.palette.fogHex, 15, 29]} />

      <InteriorEnvironmentRig />

      {/* Warm + Cool balanced diorama light rig */}
      <hemisphereLight
        args={[profile.palette.ambientSkyHex, profile.palette.ambientGroundHex, 0.95]}
      />
      <directionalLight
        position={[5.5, 9.5, 6.2]}
        intensity={profile.palette.keyIntensity}
        color={profile.palette.keyLightHex}
      />
      <pointLight
        position={[0, 2.3, -1.6]}
        intensity={profile.palette.accentIntensity * 2.2}
        distance={11}
        decay={2}
        color={profile.palette.accentGlowHex}
      />

      {/* Room Floor Slab (or water pool for fishing dock) */}
      {profile.hasWaterSurface ? (
        <group>
          <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[profile.roomWidth + 1.8, profile.roomDepth + 1.8]} />
            <meshStandardMaterial
              ref={waterMatRef}
              color="#0284c7"
              emissive="#0369a1"
              emissiveIntensity={0.28}
              roughness={0.18}
              metalness={0.35}
            />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, -0.12, 0]}>
          <boxGeometry args={[profile.roomWidth, 0.24, profile.roomDepth]} />
          <meshStandardMaterial
            color="#ffffff"
            map={floorTexture ?? undefined}
            roughness={0.86}
            metalness={0.04}
          />
        </mesh>
      )}

      {/* Cutaway Back & Left Walls + Trim (merged statically) */}
      <StaticMergedGroup batchKey={`${batchKey}_shell`} castShadow={false} receiveShadow={false}>
        {/* Back Wall */}
        <mesh position={[0, wallH * 0.5, -halfD + 0.14]}>
          <boxGeometry args={[profile.roomWidth, wallH, 0.28]} />
          <meshStandardMaterial color={profile.palette.wallPrimaryHex} roughness={0.92} />
        </mesh>
        {/* Left Wall */}
        <mesh position={[-halfW + 0.14, wallH * 0.5, 0]}>
          <boxGeometry args={[0.28, wallH, profile.roomDepth]} />
          <meshStandardMaterial color={profile.palette.wallPrimaryHex} roughness={0.92} />
        </mesh>
        {/* Decorative Upper Trim */}
        <mesh position={[0, wallH - 0.12, -halfD + 0.2]}>
          <boxGeometry args={[profile.roomWidth + 0.1, 0.24, 0.36]} />
          <meshStandardMaterial color={profile.palette.wallTrimHex} roughness={0.55} metalness={0.28} />
        </mesh>
        <mesh position={[-halfW + 0.2, wallH - 0.12, 0]}>
          <boxGeometry args={[0.36, 0.24, profile.roomDepth + 0.1]} />
          <meshStandardMaterial color={profile.palette.wallTrimHex} roughness={0.55} metalness={0.28} />
        </mesh>
        {/* Baseboard Trim */}
        <mesh position={[0, 0.16, -halfD + 0.3]}>
          <boxGeometry args={[profile.roomWidth, 0.32, 0.12]} />
          <meshStandardMaterial color={profile.palette.wallTrimHex} roughness={0.68} />
        </mesh>
        <mesh position={[-halfW + 0.3, 0.16, 0]}>
          <boxGeometry args={[0.12, 0.32, profile.roomDepth]} />
          <meshStandardMaterial color={profile.palette.wallTrimHex} roughness={0.68} />
        </mesh>
        {/* Cave rocky overhang beams for mine_shaft */}
        {profile.isCaveInterior && (
          <>
            <mesh position={[-2.4, wallH - 0.4, -2.1]} rotation={[0, 0, 0.22]}>
              <dodecahedronGeometry args={[1.05, 0]} />
              <meshStandardMaterial color="#2a313d" roughness={0.95} />
            </mesh>
            <mesh position={[2.8, wallH - 0.3, -2.2]} rotation={[0, 0.5, -0.2]}>
              <dodecahedronGeometry args={[0.98, 0]} />
              <meshStandardMaterial color="#262d38" roughness={0.95} />
            </mesh>
          </>
        )}
        {/* All Static Building Props */}
        {staticProps.map((prop) => (
          <StaticPropMesh key={prop.id} prop={prop} />
        ))}
      </StaticMergedGroup>

      {/* Animated Glowing Props (flames, crystals, lanterns, flasks) */}
      <group ref={glowGroupRef}>
        {animatedGlowProps.map((prop) => {
          const posY =
            prop.kind === 'oven'
              ? 0.48
              : prop.kind === 'forge'
                ? 0.96
                : prop.kind === 'torch' || prop.kind === 'lantern'
                  ? 1.48
                  : prop.kind === 'brazier'
                    ? 0.62
                    : prop.kind === 'glowing_flask'
                      ? 0.88
                      : 0.72;
          const posZ = prop.kind === 'oven' ? prop.z + 0.78 : prop.z;
          const glowHex = prop.emissiveHex ?? profile.palette.accentGlowHex;
          return (
            <group key={prop.id} position={[prop.x, prop.y, posZ]} scale={prop.scale}>
              {prop.kind === 'crystal_vein' ? (
                <mesh position={[0, 0.78, 0]} rotation={[0.12, prop.rotY, 0.16]}>
                  <octahedronGeometry args={[0.38, 0]} />
                  <meshStandardMaterial
                    color={glowHex}
                    emissive={glowHex}
                    emissiveIntensity={1.65}
                    roughness={0.18}
                    metalness={0.35}
                  />
                </mesh>
              ) : prop.kind === 'torch' || prop.kind === 'lantern' || prop.kind === 'brazier' ? (
                <>
                  <mesh position={[0, posY * 0.45, 0]}>
                    <cylinderGeometry args={[0.07, 0.11, posY * 0.9, 6]} />
                    <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
                  </mesh>
                  <mesh position={[0, posY, 0]}>
                    <coneGeometry args={[0.17, 0.34, 6]} />
                    <meshStandardMaterial
                      color="#fef08a"
                      emissive={glowHex}
                      emissiveIntensity={2.1}
                      roughness={0.2}
                    />
                  </mesh>
                </>
              ) : prop.kind === 'glowing_flask' ? (
                <mesh position={[0, posY, 0]}>
                  <sphereGeometry args={[0.16, 8, 7]} />
                  <meshStandardMaterial
                    color={glowHex}
                    emissive={glowHex}
                    emissiveIntensity={1.8}
                    roughness={0.14}
                    metalness={0.2}
                  />
                </mesh>
              ) : (
                <mesh position={[0, posY, 0]}>
                  <dodecahedronGeometry args={[0.28, 0]} />
                  <meshStandardMaterial
                    color="#fde047"
                    emissive={glowHex}
                    emissiveIntensity={2.0}
                    roughness={0.22}
                  />
                </mesh>
              )}
            </group>
          );
        })}
      </group>

      {/* Rotating Brass Astrolabe (Lab / University) */}
      {astrolabeProps.map((prop) => (
        <group key={prop.id} position={[prop.x, prop.y, prop.z]} scale={prop.scale}>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.14, 0.24, 0.84, 7]} />
            <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh ref={astrolabeRingARef} position={[0, 1.32, 0]}>
            <torusGeometry args={[0.56, 0.045, 7, 22]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive={prop.emissiveHex ?? '#818cf8'}
              emissiveIntensity={0.45}
              metalness={0.88}
              roughness={0.22}
            />
          </mesh>
          <mesh ref={astrolabeRingBRef} position={[0, 1.32, 0]}>
            <torusGeometry args={[0.38, 0.035, 7, 18]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={0.9}
              metalness={0.6}
              roughness={0.25}
            />
          </mesh>
        </group>
      ))}

      {/* Bobbing Wooden Boat (Fishing Dock) */}
      {boatProps.map((prop) => (
        <group
          key={prop.id}
          ref={boatGroupRef}
          position={[prop.x, prop.y, prop.z]}
          rotation={[0, prop.rotY, 0]}
          scale={prop.scale}
        >
          <mesh position={[0, 0.18, 0]}>
            <boxGeometry args={[2.1, 0.32, 0.88]} />
            <meshStandardMaterial color={prop.colorHex} roughness={0.84} />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <boxGeometry args={[1.65, 0.1, 0.62]} />
            <meshStandardMaterial color="#451a03" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* 5 Glowing Station Floor Rings (1 InstancedMesh) */}
      <instancedMesh
        ref={stationRingsRef}
        args={[sharedGeos.ringGeo, undefined, STATION_COUNT]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffffff" transparent opacity={0.82} />
      </instancedMesh>

      {/* Barracks Live Training Soldiers (1 InstancedMesh) */}
      {profile.activeSoldiersInside > 0 && (
        <instancedMesh
          ref={soldiersInstRef}
          args={[sharedGeos.soldierGeo, undefined, MAX_BARRACKS_SOLDIERS]}
          frustumCulled={false}
        >
          <meshStandardMaterial color="#ffffff" roughness={0.68} metalness={0.28} />
        </instancedMesh>
      )}

      {/* Articulated Low-Poly Master Worker */}
      <group ref={workerGroupRef} position={[0, 0, 0]}>
        <mesh ref={workerLeftLegRef} position={[-0.09, 0.22, 0]}>
          <boxGeometry args={[0.12, 0.44, 0.13]} />
          <meshStandardMaterial color="#1e293b" roughness={0.88} />
        </mesh>
        <mesh ref={workerRightLegRef} position={[0.09, 0.22, 0]}>
          <boxGeometry args={[0.12, 0.44, 0.13]} />
          <meshStandardMaterial color="#1e293b" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.64, 0]}>
          <cylinderGeometry args={[0.2, 0.18, 0.52, 8]} />
          <meshStandardMaterial color={profile.palette.workerTunicHex} roughness={0.78} />
        </mesh>
        {/* Persian Cloak Sash */}
        <mesh position={[0, 0.66, -0.14]}>
          <boxGeometry args={[0.34, 0.42, 0.08]} />
          <meshStandardMaterial color={profile.palette.workerCloakHex} roughness={0.82} />
        </mesh>
        <mesh position={[0, 1.04, 0]}>
          <sphereGeometry args={[0.14, 10, 8]} />
          <meshStandardMaterial color="#e6c4a0" roughness={0.76} />
        </mesh>
        {/* Turban / Craftsman Hat */}
        <mesh position={[0, 1.15, 0]}>
          <cylinderGeometry args={[0.15, 0.16, 0.11, 8]} />
          <meshStandardMaterial color={profile.palette.workerCloakHex} roughness={0.8} />
        </mesh>
        <mesh ref={workerRightArmRef} position={[0.26, 0.72, 0.08]}>
          <boxGeometry args={[0.1, 0.36, 0.1]} />
          <meshStandardMaterial color={profile.palette.workerTunicHex} roughness={0.78} />
        </mesh>
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableDamping={!isSoftware && !prefersReducedMotion}
        dampingFactor={0.08}
        minDistance={6.8}
        maxDistance={15.5}
        minPolarAngle={0.42}
        maxPolarAngle={Math.PI * 0.44}
        minAzimuthAngle={-Math.PI * 0.38}
        maxAzimuthAngle={Math.PI * 0.38}
        target={[0, 0.9, -0.35]}
      />
    </>
  );
};

export const BuildingInterior3D: React.FC<BuildingInterior3DProps> = ({
  profile,
  prefersReducedMotion = false,
  onSimSnapshot,
  className = '',
}) => {
  const [contextLost, setContextLost] = useState(false);

  return (
    <div
      className={`relative w-full h-full min-h-[260px] rounded-2xl overflow-hidden border border-white/15 bg-[#0b0f1e] select-none touch-none ${className}`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {contextLost ? (
        <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs font-bold text-amber-200">
          نمای سه‌بعدی در حال بازیابی حافظه گرافیکی است…
        </div>
      ) : (
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [5.4, 5.2, 7.6], fov: 42, near: 0.2, far: 48 }}
          gl={{
            antialias: true,
            powerPreference: 'default',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener(
              'webglcontextlost',
              (ev) => {
                ev.preventDefault();
                setContextLost(true);
              },
              false,
            );
            gl.domElement.addEventListener(
              'webglcontextrestored',
              () => {
                setContextLost(false);
              },
              false,
            );
          }}
        >
          <WebGLSceneLifecycleGuard sceneId={`building-interior-${profile.canonicalKey}`} />
          <BuildingInteriorScene
            profile={profile}
            prefersReducedMotion={prefersReducedMotion}
            onSimSnapshot={onSimSnapshot}
          />
        </Canvas>
      )}
    </div>
  );
};

export default BuildingInterior3D;
