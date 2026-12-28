/**
 * @file AncestralMausoleum3D.tsx
 * @description 3D Monument for Ancestral Mausoleum & Memorial Garden (باغ مزار و آرامگاه نیاکان)
 * (Roadmap 3, Phase 26 — Wave 4: Ancient Ritual & Culture Finale, Milestone 106/200 / 53%).
 * Features:
 * - Grounded stepped travertine courtyard terrace via sampleSlopedFoundation.
 * - Central turquoise reflecting pool & carved octagonal mausoleum pavilion with 8 InstancedMesh columns,
 *   pointed turquoise-glazed low-poly dome (LatheGeometry), lapis drum collar, and golden finial.
 * - Four symmetrical vaulted memorial arcades (طاق‌نماهای آرام) framing the garden quadrants.
 * - Ancient Persian cypress trees (سروهای کهنسال) batched via InstancedMesh with subtle per-instance tinting.
 * - Glowing memorial spirit lanterns (فانوس‌های یادبود) reacting to nightIntensity.
 * - Rising luminous soul-essence motes via InstancedMesh (scaled by graphicsQuality & Auto-Lite thermalPresetId).
 * - Interactive Persian WorldHtml badge showing soul essence extraction, reincarnation wisdom,
 *   weathering alert, and all 3 active synergies (including the 20-monument grand legacy seal).
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  ANCESTRAL_MAUSOLEUM_MODE_PRESETS,
  type AncestralMausoleumSnapshot,
} from '../utils/iranShahrAncestralMausoleumEngine';

export interface AncestralMausoleum3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: AncestralMausoleumSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  onSelectMausoleum?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _mausInstObj = new THREE.Object3D();
const _mausInstColor = new THREE.Color();

const PAVILION_COLUMN_COUNT = 8;
const PAVILION_COLUMN_RADIUS = 3.55;

const CYPRESS_POSITIONS: ReadonlyArray<readonly [number, number, number]> = [
  [-8.2, -7.8, 1.08],
  [-4.6, -8.4, 0.94],
  [4.6, -8.4, 0.98],
  [8.2, -7.8, 1.12],
  [-8.2, 7.8, 1.04],
  [-4.6, 8.4, 0.92],
  [4.6, 8.4, 0.96],
  [8.2, 7.8, 1.06],
  [-8.4, -3.4, 0.88],
  [-8.4, 3.4, 0.95],
  [8.4, -3.4, 0.93],
  [8.4, 3.4, 0.9],
];
const CYPRESS_COUNT = CYPRESS_POSITIONS.length;

const LANTERN_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [-5.6, -5.6],
  [5.6, -5.6],
  [-5.6, 5.6],
  [5.6, 5.6],
  [-2.6, 6.8],
  [2.6, 6.8],
  [-6.8, 0],
  [6.8, 0],
];
const LANTERN_COUNT = LANTERN_POSITIONS.length;

const ARCADE_SIDES: ReadonlyArray<readonly [number, number, number]> = [
  [0, -9.2, 0],
  [0, 9.2, Math.PI],
  [-9.2, 0, Math.PI / 2],
  [9.2, 0, -Math.PI / 2],
];

export const AncestralMausoleum3D: React.FC<AncestralMausoleum3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  thermalPresetId = 'high_quality',
  onSelectMausoleum,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);

  const columnsRef = useRef<THREE.InstancedMesh | null>(null);
  const cypressTrunksRef = useRef<THREE.InstancedMesh | null>(null);
  const cypressLowerRef = useRef<THREE.InstancedMesh | null>(null);
  const cypressUpperRef = useRef<THREE.InstancedMesh | null>(null);
  const lanternPostsRef = useRef<THREE.InstancedMesh | null>(null);
  const lanternGlobesRef = useRef<THREE.InstancedMesh | null>(null);
  const spiritMotesRef = useRef<THREE.InstancedMesh | null>(null);

  const domeFinialRef = useRef<THREE.Mesh | null>(null);
  const spiritFlameRef = useRef<THREE.Mesh | null>(null);

  const lanternGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const domeMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const poolWaterMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const goldMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const isLowThermal = thermalPresetId === 'ultra_cool';
  const moteCount = isLowThermal ? 12 : graphicsQuality === 'medium' ? 22 : 36;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 64, groundY, 12.6, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  const sharedResources = useMemo(() => {
    // Stepped garden terrace & central water channels
    const outerTerraceGeo = new THREE.BoxGeometry(22.0, 0.68, 22.0);
    const innerLawnGeo = new THREE.BoxGeometry(18.6, 0.24, 18.6);
    const crossPathNSGeo = new THREE.BoxGeometry(3.0, 0.28, 20.6);
    const crossPathEWGeo = new THREE.BoxGeometry(20.6, 0.28, 3.0);

    // Central reflecting pool (حوض مرکزی آرامگاه)
    const poolRimGeo = new THREE.CylinderGeometry(5.6, 5.9, 0.45, 8);
    const poolWaterGeo = new THREE.CylinderGeometry(5.05, 5.05, 0.14, 8);

    // Octagonal marble mausoleum plinth & stepped podium
    const podiumGeo = new THREE.CylinderGeometry(4.45, 4.9, 0.92, 8);
    const sarcophagusGeo = new THREE.BoxGeometry(2.1, 0.95, 1.35);
    const sarcophagusCapGeo = new THREE.BoxGeometry(2.3, 0.22, 1.55);

    // Instanced 8 pavilion columns
    const columnGeo = new THREE.CylinderGeometry(0.28, 0.34, 4.6, 8);

    // Pavilion ring collar, drum & Persian bulbous dome via LatheGeometry
    const corniceGeo = new THREE.CylinderGeometry(4.25, 4.05, 0.72, 8);
    const collarGeo = new THREE.TorusGeometry(3.62, 0.22, 6, 16);
    const domePoints = [
      new THREE.Vector2(0.0, 3.45),
      new THREE.Vector2(0.65, 2.85),
      new THREE.Vector2(1.55, 2.35),
      new THREE.Vector2(2.65, 1.55),
      new THREE.Vector2(3.15, 0.85),
      new THREE.Vector2(2.92, 0.25),
      new THREE.Vector2(2.75, 0.0),
    ];
    const domeGeo = new THREE.LatheGeometry(domePoints, 16);
    const finialStemGeo = new THREE.CylinderGeometry(0.09, 0.16, 1.15, 6);
    const finialOrbGeo = new THREE.OctahedronGeometry(0.34, 0);
    const spiritFlameGeo = new THREE.OctahedronGeometry(0.56, 0);

    // Four surrounding memorial arcades (طاق‌نماهای آرام)
    const arcadeBackGeo = new THREE.BoxGeometry(10.8, 3.4, 0.78);
    const arcadeTopGeo = new THREE.BoxGeometry(11.2, 0.55, 1.15);
    const arcadeArchGeo = new THREE.TorusGeometry(1.15, 0.2, 6, 12, Math.PI);

    // Instanced Persian cypress trees (سروهای کهنسال)
    const cypressTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.65, 6);
    const cypressLowerGeo = new THREE.ConeGeometry(1.05, 4.6, 7);
    const cypressUpperGeo = new THREE.ConeGeometry(0.76, 3.9, 7);

    // Instanced memorial spirit lanterns
    const lanternPostGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.9, 6);
    const lanternGlobeGeo = new THREE.OctahedronGeometry(0.34, 0);

    // Rising soul-essence motes
    const moteGeo = new THREE.OctahedronGeometry(0.12, 0);

    // PBR Materials with clear roughness/metalness contrast (>= 0.25)
    const travertineMat = new THREE.MeshStandardMaterial({
      color: '#d8cdb8',
      roughness: 0.86,
      metalness: 0.05,
      flatShading: true,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#6e6a63',
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
    });
    const gardenTurfMat = new THREE.MeshStandardMaterial({
      color: '#2d6a4f',
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      emissive: '#06b6d4',
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.42,
    });
    const domeMat = new THREE.MeshStandardMaterial({
      color: '#0891b2',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.36,
    });
    const lapisMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.32,
      metalness: 0.28,
      flatShading: true,
    });
    const marbleMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.45,
      metalness: 0.1,
      flatShading: true,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.92,
    });
    const cypressTrunkMat = new THREE.MeshStandardMaterial({
      color: '#5c4033',
      roughness: 0.95,
      metalness: 0.02,
      flatShading: true,
    });
    const cypressFoliageMat = new THREE.MeshStandardMaterial({
      color: '#1b4332',
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#4a3f35',
      roughness: 0.32,
      metalness: 0.82,
      flatShading: true,
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#22d3ee',
      emissiveIntensity: 1.25,
      roughness: 0.18,
      toneMapped: false,
    });
    const spiritFlameMat = new THREE.MeshStandardMaterial({
      color: '#f5f3ff',
      emissive: '#38bdf8',
      emissiveIntensity: 1.35,
      roughness: 0.18,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    const moteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#67e8f9',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });

    return {
      outerTerraceGeo,
      innerLawnGeo,
      crossPathNSGeo,
      crossPathEWGeo,
      poolRimGeo,
      poolWaterGeo,
      podiumGeo,
      sarcophagusGeo,
      sarcophagusCapGeo,
      columnGeo,
      corniceGeo,
      collarGeo,
      domeGeo,
      finialStemGeo,
      finialOrbGeo,
      spiritFlameGeo,
      arcadeBackGeo,
      arcadeTopGeo,
      arcadeArchGeo,
      cypressTrunkGeo,
      cypressLowerGeo,
      cypressUpperGeo,
      lanternPostGeo,
      lanternGlobeGeo,
      moteGeo,
      travertineMat,
      darkStoneMat,
      gardenTurfMat,
      poolWaterMat,
      domeMat,
      lapisMat,
      marbleMat,
      goldMat,
      cypressTrunkMat,
      cypressFoliageMat,
      bronzeMat,
      lanternGlowMat,
      spiritFlameMat,
      moteMat,
    };
  }, []);

  useEffect(() => {
    lanternGlowMatRef.current = sharedResources.lanternGlowMat;
    domeMatRef.current = sharedResources.domeMat;
    poolWaterMatRef.current = sharedResources.poolWaterMat;
    goldMatRef.current = sharedResources.goldMat;
  }, [sharedResources]);

  // Deterministic GPU cleanup on unmount
  useEffect(() => {
    return () => {
      Object.values(sharedResources).forEach((res) => {
        if (res && typeof (res as THREE.BufferGeometry).dispose === 'function') {
          (res as THREE.BufferGeometry).dispose();
        }
      });
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // Populate instanced pavilion columns, ancient cypress trees, and memorial lanterns
  useEffect(() => {
    const columns = columnsRef.current;
    if (columns) {
      for (let i = 0; i < PAVILION_COLUMN_COUNT; i += 1) {
        const angle = (i * Math.PI * 2) / PAVILION_COLUMN_COUNT + Math.PI / 8;
        _mausInstObj.position.set(
          Math.cos(angle) * PAVILION_COLUMN_RADIUS,
          4.0,
          Math.sin(angle) * PAVILION_COLUMN_RADIUS,
        );
        _mausInstObj.rotation.set(0, -angle, 0);
        _mausInstObj.scale.setScalar(1);
        _mausInstObj.updateMatrix();
        columns.setMatrixAt(i, _mausInstObj.matrix);
      }
      columns.instanceMatrix.needsUpdate = true;
      columns.computeBoundingSphere();
    }

    const trunks = cypressTrunksRef.current;
    const lowers = cypressLowerRef.current;
    const uppers = cypressUpperRef.current;
    if (trunks && lowers && uppers) {
      for (let i = 0; i < CYPRESS_COUNT; i += 1) {
        const [cx, cz, s] = CYPRESS_POSITIONS[i];

        _mausInstObj.position.set(cx, 1.4, cz);
        _mausInstObj.rotation.set(0, i * 0.7, 0);
        _mausInstObj.scale.set(s, s, s);
        _mausInstObj.updateMatrix();
        trunks.setMatrixAt(i, _mausInstObj.matrix);

        _mausInstObj.position.set(cx, 3.85 * s, cz);
        _mausInstObj.rotation.set(0, i * 0.45, 0);
        _mausInstObj.scale.set(s, s, s);
        _mausInstObj.updateMatrix();
        lowers.setMatrixAt(i, _mausInstObj.matrix);

        _mausInstObj.position.set(cx, 6.25 * s, cz);
        _mausInstObj.rotation.set(0, i * 0.9, 0);
        _mausInstObj.scale.set(s * 0.96, s, s * 0.96);
        _mausInstObj.updateMatrix();
        uppers.setMatrixAt(i, _mausInstObj.matrix);

        const tint = 0.88 + (i % 4) * 0.08;
        _mausInstColor.setRGB(0.14 * tint, 0.42 * tint, 0.28 * tint);
        lowers.setColorAt(i, _mausInstColor);
        uppers.setColorAt(i, _mausInstColor);
      }
      trunks.instanceMatrix.needsUpdate = true;
      lowers.instanceMatrix.needsUpdate = true;
      uppers.instanceMatrix.needsUpdate = true;
      if (lowers.instanceColor) lowers.instanceColor.needsUpdate = true;
      if (uppers.instanceColor) uppers.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      lowers.computeBoundingSphere();
      uppers.computeBoundingSphere();
    }

    const posts = lanternPostsRef.current;
    const globes = lanternGlobesRef.current;
    if (posts && globes) {
      for (let i = 0; i < LANTERN_COUNT; i += 1) {
        const [lx, lz] = LANTERN_POSITIONS[i];
        _mausInstObj.position.set(lx, 1.55, lz);
        _mausInstObj.rotation.set(0, 0, 0);
        _mausInstObj.scale.setScalar(1);
        _mausInstObj.updateMatrix();
        posts.setMatrixAt(i, _mausInstObj.matrix);

        _mausInstObj.position.set(lx, 2.72, lz);
        _mausInstObj.rotation.set(0, i * 0.5, 0);
        _mausInstObj.scale.setScalar(1);
        _mausInstObj.updateMatrix();
        globes.setMatrixAt(i, _mausInstObj.matrix);
      }
      posts.instanceMatrix.needsUpdate = true;
      globes.instanceMatrix.needsUpdate = true;
      posts.computeBoundingSphere();
      globes.computeBoundingSphere();
    }
  }, []);

  // Deterministic spirit-essence motes swirling gently above the dome and lanterns
  const moteSeeds = useMemo(() => {
    const seeds: Array<{
      radius: number;
      baseY: number;
      speed: number;
      phase: number;
      scale: number;
      isGold: boolean;
    }> = [];
    for (let i = 0; i < moteCount; i += 1) {
      const frac = ((i + 1) * 0.6180339) % 1;
      seeds.push({
        radius: 1.6 + frac * 6.2,
        baseY: 2.8 + (i % 5) * 1.15,
        speed: 0.38 + (((i * 19) % 100) / 100) * 0.45,
        phase: (i * 0.87) % (Math.PI * 2),
        scale: 0.55 + (((i * 23) % 100) / 100) * 0.65,
        isGold: snapshot.hasTwentyMonumentsLegacySynergy ? i % 2 === 0 : i % 3 === 0,
      });
    }
    return seeds;
  }, [moteCount, snapshot.hasTwentyMonumentsLegacySynergy]);

  useEffect(() => {
    const mesh = spiritMotesRef.current;
    if (!mesh) return;
    for (let i = 0; i < moteCount; i += 1) {
      const seed = moteSeeds[i];
      _mausInstColor.set(seed.isGold ? '#fde047' : '#67e8f9');
      mesh.setColorAt(i, _mausInstColor);
      if (prefersReducedMotion) {
        _mausInstObj.position.set(
          Math.cos(seed.phase) * seed.radius,
          seed.baseY + 1.2,
          Math.sin(seed.phase) * seed.radius,
        );
        _mausInstObj.rotation.set(0, seed.phase, 0);
        _mausInstObj.scale.setScalar(seed.scale);
        _mausInstObj.updateMatrix();
        mesh.setMatrixAt(i, _mausInstObj.matrix);
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (prefersReducedMotion) mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [moteCount, moteSeeds, prefersReducedMotion]);

  const modeGlowScale =
    snapshot.ritualMode === 'grand_soul_extraction_vigil'
      ? 1.38
      : snapshot.ritualMode === 'serene_ancestral_pilgrimage'
        ? 1.08
        : 1.0;
  const legacyBoost = snapshot.hasTwentyMonumentsLegacySynergy ? 1.25 : 1.0;
  const lanternHealth = Math.max(0.6, 1.0 - (snapshot.lanternWeatheringPercent / 100) * 0.4);

  // Strict Zero-Allocation useFrame loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );
    const pulse = prefersReducedMotion
      ? 1
      : 0.92 + Math.sin(t * 2.4) * 0.06 + Math.cos(t * 1.5) * 0.02;

    if (lanternGlowMatRef.current) {
      lanternGlowMatRef.current.emissiveIntensity =
        (0.62 + clampedNight * 1.85) * modeGlowScale * legacyBoost * lanternHealth * pulse;
    }
    if (domeMatRef.current) {
      domeMatRef.current.emissiveIntensity =
        (0.2 + clampedNight * 0.56) * modeGlowScale * legacyBoost * lanternHealth;
    }
    if (poolWaterMatRef.current) {
      poolWaterMatRef.current.emissiveIntensity =
        (0.18 + clampedNight * 0.45) * modeGlowScale * pulse;
    }
    if (goldMatRef.current) {
      goldMatRef.current.emissiveIntensity =
        (0.36 + clampedNight * 0.88) * modeGlowScale * legacyBoost;
    }

    if (domeFinialRef.current) {
      domeFinialRef.current.rotation.y = prefersReducedMotion ? 0 : t * 0.48;
    }

    if (spiritFlameRef.current) {
      if (prefersReducedMotion) {
        spiritFlameRef.current.position.y = 3.25;
        spiritFlameRef.current.scale.setScalar(1);
      } else {
        spiritFlameRef.current.position.y = 3.25 + Math.sin(t * 2.2) * 0.22;
        spiritFlameRef.current.rotation.y = t * 0.85;
        const s = 0.92 + Math.sin(t * 3.1) * 0.08;
        spiritFlameRef.current.scale.set(s, s * 1.25, s);
      }
    }

    const motes = spiritMotesRef.current;
    if (motes && !prefersReducedMotion) {
      for (let i = 0; i < moteCount; i += 1) {
        const seed = moteSeeds[i];
        const cycle = (t * seed.speed + seed.phase) % 3.4;
        const angle = seed.phase + t * 0.36;
        const radial = seed.radius * (0.9 + Math.sin(t * 0.5 + seed.phase) * 0.12);
        _mausInstObj.position.set(
          Math.cos(angle) * radial,
          seed.baseY + cycle * 1.45,
          Math.sin(angle) * radial,
        );
        _mausInstObj.rotation.set(t * 0.6 + seed.phase, t * 0.8, 0);
        _mausInstObj.scale.setScalar(
          Math.max(0.04, seed.scale * (1 - cycle / 3.8) * lanternHealth),
        );
        _mausInstObj.updateMatrix();
        motes.setMatrixAt(i, _mausInstObj.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = ANCESTRAL_MAUSOLEUM_MODE_PRESETS[snapshot.ritualMode];

  const handleOpenDetails = () => {
    if (onSelectMausoleum) {
      onSelectMausoleum();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
    }
  };

  return (
    <group
      position={[worldX, foundationSample.floorLocalY, worldZ]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        handleOpenDetails();
      }}
    >
      {/* تراس سنگی چهارگوش و باغ سرو */}
      <mesh
        geometry={sharedResources.outerTerraceGeo}
        material={sharedResources.darkStoneMat}
        position={[0, 0.34, 0]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.innerLawnGeo}
        material={sharedResources.gardenTurfMat}
        position={[0, 0.72, 0]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.crossPathNSGeo}
        material={sharedResources.travertineMat}
        position={[0, 0.76, 0]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.crossPathEWGeo}
        material={sharedResources.travertineMat}
        position={[0, 0.76, 0]}
        receiveShadow
      />

      {/* حوض آرامش مرکزی */}
      <mesh
        geometry={sharedResources.poolRimGeo}
        material={sharedResources.travertineMat}
        position={[0, 0.92, 0]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.poolWaterGeo}
        material={sharedResources.poolWaterMat}
        position={[0, 1.11, 0]}
      />

      {/* سکوی هشت‌ضلعی و سنگ مزار مرمرین نیاکان */}
      <mesh
        geometry={sharedResources.podiumGeo}
        material={sharedResources.travertineMat}
        position={[0, 1.38, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.sarcophagusGeo}
        material={sharedResources.marbleMat}
        position={[0, 2.28, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.sarcophagusCapGeo}
        material={sharedResources.lapisMat}
        position={[0, 2.86, 0]}
      />
      <mesh
        ref={spiritFlameRef}
        geometry={sharedResources.spiritFlameGeo}
        material={sharedResources.spiritFlameMat}
        position={[0, 3.25, 0]}
      />

      {/* ۸ ستون هشت‌ضلعی کلاهفرنگی آرامگاه (InstancedMesh) */}
      <instancedMesh
        ref={columnsRef}
        args={[sharedResources.columnGeo, sharedResources.marbleMat, PAVILION_COLUMN_COUNT]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* تاج و گنبد فیروزه‌ای کاشی‌کاری‌شده */}
      <mesh
        geometry={sharedResources.corniceGeo}
        material={sharedResources.travertineMat}
        position={[0, 6.62, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.collarGeo}
        material={sharedResources.lapisMat}
        position={[0, 7.05, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={sharedResources.domeGeo}
        material={sharedResources.domeMat}
        position={[0, 7.12, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.finialStemGeo}
        material={sharedResources.goldMat}
        position={[0, 11.05, 0]}
      />
      <mesh
        ref={domeFinialRef}
        geometry={sharedResources.finialOrbGeo}
        material={sharedResources.goldMat}
        position={[0, 11.72, 0]}
      />

      {/* چهار طاق‌نمای آرام پیرامونی */}
      {ARCADE_SIDES.map(([ax, az, rotY], idx) => (
        <group key={idx} position={[ax, 2.35, az]} rotation={[0, rotY, 0]}>
          <mesh
            geometry={sharedResources.arcadeBackGeo}
            material={sharedResources.travertineMat}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.arcadeTopGeo}
            material={sharedResources.lapisMat}
            position={[0, 1.88, 0]}
          />
          <mesh
            geometry={sharedResources.arcadeArchGeo}
            material={sharedResources.domeMat}
            position={[-2.9, -0.35, 0.45]}
          />
          <mesh
            geometry={sharedResources.arcadeArchGeo}
            material={sharedResources.domeMat}
            position={[0, -0.35, 0.45]}
          />
          <mesh
            geometry={sharedResources.arcadeArchGeo}
            material={sharedResources.domeMat}
            position={[2.9, -0.35, 0.45]}
          />
        </group>
      ))}

      {/* سروهای کهنسال باغ مزار (InstancedMesh) */}
      <instancedMesh
        ref={cypressTrunksRef}
        args={[sharedResources.cypressTrunkGeo, sharedResources.cypressTrunkMat, CYPRESS_COUNT]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={cypressLowerRef}
        args={[sharedResources.cypressLowerGeo, sharedResources.cypressFoliageMat, CYPRESS_COUNT]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={cypressUpperRef}
        args={[sharedResources.cypressUpperGeo, sharedResources.cypressFoliageMat, CYPRESS_COUNT]}
        castShadow
        frustumCulled={false}
      />

      {/* فانوس‌های روح و یادبود در گذرگاه‌های باغ (InstancedMesh) */}
      <instancedMesh
        ref={lanternPostsRef}
        args={[sharedResources.lanternPostGeo, sharedResources.bronzeMat, LANTERN_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={lanternGlobesRef}
        args={[sharedResources.lanternGlobeGeo, sharedResources.lanternGlowMat, LANTERN_COUNT]}
        frustumCulled={false}
      />

      {/* ذرات نورانی جوهر روح فراز گنبد و فانوس‌ها (InstancedMesh) */}
      <instancedMesh
        ref={spiritMotesRef}
        args={[sharedResources.moteGeo, sharedResources.moteMat, moteCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 14.0, 0]} center>
        <div
          dir="rtl"
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            handleOpenDetails();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation();
              handleOpenDetails();
            }
          }}
          className={`pointer-events-auto select-none px-3.5 py-2.5 rounded-2xl shadow-2xl transition-all duration-200 cursor-pointer border ${
            hovered
              ? 'bg-cyan-950/95 border-cyan-300 text-white scale-105 ring-2 ring-cyan-400/50'
              : snapshot.needsLanternRestoration
                ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                : snapshot.hasTwentyMonumentsLegacySynergy
                  ? 'bg-indigo-950/95 border-amber-300/80 text-amber-50'
                  : 'bg-slate-950/92 border-cyan-400/55 text-slate-100 hover:border-cyan-300'
          } min-w-[242px] max-w-[322px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-cyan-500/35 pb-1.5 mb-1.5">
            <span className="text-cyan-200 font-bold text-xs truncate">
              🕯️ باغ مزار و آرامگاه نیاکان
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">استخراج جوهر روح:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              +{snapshot.soulEssenceBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">خرد باززایی:</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              +{snapshot.reincarnationWisdomBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">قدرت قهرمانان باززایی:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.heroRevivalPowerBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {snapshot.needsLanternRestoration && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به مرمت فانوس‌ها و طاق‌نماها (
                {snapshot.lanternWeatheringPercent.toLocaleString('fa-IR')}٪ فرسایش)
              </span>
            </div>
          )}

          {snapshot.hasWatchtowerLanternVigilSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              🗼 پاسداشت فانوس‌ها: دیده‌بانی + آرامگاه نیاکان
            </div>
          )}

          {snapshot.hasPasargadaeCypressGardenSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] text-emerald-200 font-medium truncate">
              🌿 باغ سرو جاودان: پاسارگاد + آرامگاه نیاکان
            </div>
          )}

          {snapshot.hasTwentyMonumentsLegacySynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-indigo-500/25 border border-amber-300/60 text-[10px] text-amber-200 font-medium truncate">
              👑 میراث کامل ایران‌شهر: هر ۲۰ بنای تاریخی
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت باغ مزار و جوهر روح)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
