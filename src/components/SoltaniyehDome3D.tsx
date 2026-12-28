/**
 * @file SoltaniyehDome3D.tsx
 * @description 3D Monument for Soltaniyeh Dome (گنبد سلطانیه)
 * (Roadmap 3, Phase 24 — Wave 4: Ancient Ritual & Culture, Milestone 104/200 / 52%).
 * Features:
 * - Grounded stepped octagonal plinth & Ilkhanid brick portal via sampleSlopedFoundation.
 * - Monumental octagonal mausoleum drum with 8 arched iwan gallery bays & cobalt/turquoise tile bands.
 * - Iconic egg-shaped double-shell Turquoise Dome built with LatheGeometry, 16 geometric meridian
 *   tile ribs via InstancedMesh, and a crowning golden spire finial.
 * - 8 perimeter slender minarets with muqarnas turquoise collars & golden caps rendered via InstancedMesh
 *   to keep Draw Calls minimal on mobile GPUs.
 * - Night-lit arched gallery windows & courtyard lanterns responding to nightIntensity.
 * - Rising turquoise & gold evolution motes via InstancedMesh (scaled by graphicsQuality & Auto-Lite thermalPresetId).
 * - Interactive Persian WorldHtml badge showing evolution boost, origin energy, architectural wonder score,
 *   tile weathering alert, and active monument synergies.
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
  SOLTANIYEH_MODE_PRESETS,
  type SoltaniyehSnapshot,
} from '../utils/iranShahrSoltaniyehEngine';
import { applyProceduralPbrMapsToMaterial } from '../utils/proceduralPbrTextureCache';

export interface SoltaniyehDome3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: SoltaniyehSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  onSelectSoltaniyeh?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _soltaniyehInstObj = new THREE.Object3D();
const _soltaniyehInstColor = new THREE.Color();

const OCTAGON_COUNT = 8;
const DOME_RIB_COUNT = 16;
const LANTERN_ANGLES: readonly number[] = [
  Math.PI * 0.25,
  Math.PI * 0.75,
  Math.PI * 1.25,
  Math.PI * 1.75,
];

export const SoltaniyehDome3D: React.FC<SoltaniyehDome3DProps> = ({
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
  onSelectSoltaniyeh,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);

  const minaretsShaftRef = useRef<THREE.InstancedMesh | null>(null);
  const minaretsCollarRef = useRef<THREE.InstancedMesh | null>(null);
  const minaretsCapRef = useRef<THREE.InstancedMesh | null>(null);
  const galleryArchMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const galleryWindowMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const domeRibsMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const evolutionMotesRef = useRef<THREE.InstancedMesh | null>(null);
  const finialOrbRef = useRef<THREE.Mesh | null>(null);

  const domeTurquoiseMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const galleryGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const finialGoldMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const lanternGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const isLowThermal = thermalPresetId === 'ultra_cool';
  const moteCount = isLowThermal ? 10 : graphicsQuality === 'medium' ? 16 : 32;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 64, groundY, 12.6, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  const sharedResources = useMemo(() => {
    // Stepped octagonal plinth & ceremonial entrance terrace
    const lowerPlinthGeo = new THREE.CylinderGeometry(11.6, 12.3, 0.72, 8);
    const upperPlinthGeo = new THREE.CylinderGeometry(9.2, 9.6, 0.62, 8);
    const entranceApronGeo = new THREE.BoxGeometry(5.6, 0.44, 4.6);
    const stairStepGeo = new THREE.BoxGeometry(4.8, 0.24, 1.15);

    // Monumental octagonal Ilkhanid brick drum & upper gallery collar
    const lowerOctagonDrumGeo = new THREE.CylinderGeometry(7.2, 7.6, 6.2, 8);
    const upperGalleryDrumGeo = new THREE.CylinderGeometry(6.1, 6.65, 2.35, 8);
    const turquoiseCorniceGeo = new THREE.CylinderGeometry(6.45, 6.45, 0.42, 8);
    const drumCollarGeo = new THREE.TorusGeometry(4.72, 0.26, 6, 20);

    // Entrance Pishtaq (سردر ایوان ورودی)
    const pishtaqFrameGeo = new THREE.BoxGeometry(4.1, 5.2, 1.8);
    const pishtaqRecessGeo = new THREE.BoxGeometry(2.6, 3.85, 1.1);
    const pishtaqArchGeo = new THREE.TorusGeometry(1.25, 0.24, 6, 12, Math.PI);

    // Authentic egg-shaped pointed Soltaniyeh Turquoise Dome via LatheGeometry
    const domeProfile: THREE.Vector2[] = [
      new THREE.Vector2(4.45, 0.0),
      new THREE.Vector2(4.62, 0.95),
      new THREE.Vector2(4.45, 2.25),
      new THREE.Vector2(3.92, 3.65),
      new THREE.Vector2(3.02, 5.05),
      new THREE.Vector2(1.85, 6.25),
      new THREE.Vector2(0.75, 7.1),
      new THREE.Vector2(0.0, 7.55),
    ];
    const turquoiseDomeGeo = new THREE.LatheGeometry(domeProfile, 20);

    // Crown golden spire finial (سَرَک طلایی گنبد)
    const finialBaseGeo = new THREE.CylinderGeometry(0.45, 0.65, 0.55, 8);
    const finialShaftGeo = new THREE.CylinderGeometry(0.08, 0.14, 2.05, 6);
    const finialOrbGeo = new THREE.OctahedronGeometry(0.32, 0);

    // Instanced 8 perimeter minarets (مناره‌های هشت‌گانه پیرامونی)
    const minaretShaftGeo = new THREE.CylinderGeometry(0.36, 0.46, 3.8, 8);
    const minaretCollarGeo = new THREE.CylinderGeometry(0.56, 0.44, 0.48, 8);
    const minaretCapGeo = new THREE.ConeGeometry(0.42, 1.1, 8);

    // Instanced 8 gallery bays, glowing windows & 16 meridian dome tile ribs
    const galleryArchGeo = new THREE.BoxGeometry(2.55, 2.05, 0.55);
    const galleryWindowGeo = new THREE.BoxGeometry(1.45, 1.55, 0.25);
    const domeRibGeo = new THREE.BoxGeometry(0.2, 6.2, 0.28);

    // Courtyard lanterns & rising evolution motes
    const lanternPostGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.45, 6);
    const lanternOrbGeo = new THREE.OctahedronGeometry(0.24, 0);
    const moteGeo = new THREE.OctahedronGeometry(0.11, 0);

    // Low-poly PBR materials with strong roughness/metalness contrast (>= 0.25)
    const stonePlinthMat = new THREE.MeshStandardMaterial({
      color: '#8c7e6a',
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    const ilkhanidBrickMat = new THREE.MeshStandardMaterial({
      color: '#c99763',
      roughness: 0.84,
      metalness: 0.06,
      flatShading: true,
    });
    const warmTerracottaMat = new THREE.MeshStandardMaterial({
      color: '#9e6238',
      roughness: 0.82,
      metalness: 0.08,
      flatShading: true,
    });
    const domeTurquoiseMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0891b2',
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.34,
    });
    const lapisCobaltMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      emissive: '#1e40af',
      emissiveIntensity: 0.2,
      roughness: 0.3,
      metalness: 0.32,
    });
    const finialGoldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.92,
    });
    const galleryGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.72,
      roughness: 0.28,
      toneMapped: false,
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fb923c',
      emissiveIntensity: 1.25,
      roughness: 0.2,
      toneMapped: false,
    });
    const moteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#22d3ee',
      emissiveIntensity: 1.15,
      roughness: 0.22,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });

    return {
      lowerPlinthGeo,
      upperPlinthGeo,
      entranceApronGeo,
      stairStepGeo,
      lowerOctagonDrumGeo,
      upperGalleryDrumGeo,
      turquoiseCorniceGeo,
      drumCollarGeo,
      pishtaqFrameGeo,
      pishtaqRecessGeo,
      pishtaqArchGeo,
      turquoiseDomeGeo,
      finialBaseGeo,
      finialShaftGeo,
      finialOrbGeo,
      minaretShaftGeo,
      minaretCollarGeo,
      minaretCapGeo,
      galleryArchGeo,
      galleryWindowGeo,
      domeRibGeo,
      lanternPostGeo,
      lanternOrbGeo,
      moteGeo,
      stonePlinthMat,
      ilkhanidBrickMat,
      warmTerracottaMat,
      domeTurquoiseMat,
      lapisCobaltMat,
      finialGoldMat,
      galleryGlowMat,
      lanternGlowMat,
      moteMat,
    };
  }, []);

  useEffect(() => {
    domeTurquoiseMatRef.current = sharedResources.domeTurquoiseMat;
    galleryGlowMatRef.current = sharedResources.galleryGlowMat;
    finialGoldMatRef.current = sharedResources.finialGoldMat;
    lanternGlowMatRef.current = sharedResources.lanternGlowMat;
  }, [sharedResources]);

  useEffect(() => {
    const pbrOpts = {
      isAutoLite: isLowThermal,
      applyAlbedoMap: true,
      applyRoughnessMap: true,
      applyNormalMap: true,
    };
    applyProceduralPbrMapsToMaterial(
      sharedResources.domeTurquoiseMat,
      'dome_turquoise_tile',
      graphicsQuality,
      pbrOpts,
    );
    applyProceduralPbrMapsToMaterial(
      sharedResources.lapisCobaltMat,
      'dome_turquoise_tile',
      graphicsQuality,
      pbrOpts,
    );
    applyProceduralPbrMapsToMaterial(
      sharedResources.stonePlinthMat,
      'building_adobe_stone',
      graphicsQuality,
      pbrOpts,
    );
    applyProceduralPbrMapsToMaterial(
      sharedResources.ilkhanidBrickMat,
      'building_adobe_stone',
      graphicsQuality,
      pbrOpts,
    );
    applyProceduralPbrMapsToMaterial(
      sharedResources.warmTerracottaMat,
      'building_adobe_stone',
      graphicsQuality,
      pbrOpts,
    );
    applyProceduralPbrMapsToMaterial(
      sharedResources.finialGoldMat,
      'metal_bronze_armor',
      graphicsQuality,
      pbrOpts,
    );
  }, [sharedResources, graphicsQuality, isLowThermal]);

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

  // Populate 8 perimeter minarets, 8 gallery arches/windows, and 16 dome meridian ribs via InstancedMesh
  useEffect(() => {
    const shafts = minaretsShaftRef.current;
    const collars = minaretsCollarRef.current;
    const caps = minaretsCapRef.current;
    const arches = galleryArchMeshRef.current;
    const windows = galleryWindowMeshRef.current;
    const ribs = domeRibsMeshRef.current;

    if (shafts && collars && caps) {
      for (let i = 0; i < OCTAGON_COUNT; i += 1) {
        const angle = (i * Math.PI * 2) / OCTAGON_COUNT + Math.PI / 8;
        const radius = 5.85;
        const mx = Math.cos(angle) * radius;
        const mz = Math.sin(angle) * radius;

        _soltaniyehInstObj.position.set(mx, 11.15, mz);
        _soltaniyehInstObj.rotation.set(0, -angle, 0);
        _soltaniyehInstObj.scale.setScalar(1);
        _soltaniyehInstObj.updateMatrix();
        shafts.setMatrixAt(i, _soltaniyehInstObj.matrix);

        _soltaniyehInstObj.position.set(mx, 13.05, mz);
        _soltaniyehInstObj.updateMatrix();
        collars.setMatrixAt(i, _soltaniyehInstObj.matrix);

        _soltaniyehInstObj.position.set(mx, 13.85, mz);
        _soltaniyehInstObj.updateMatrix();
        caps.setMatrixAt(i, _soltaniyehInstObj.matrix);
      }
      shafts.instanceMatrix.needsUpdate = true;
      collars.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      shafts.computeBoundingSphere();
      collars.computeBoundingSphere();
      caps.computeBoundingSphere();
    }

    if (arches && windows) {
      for (let i = 0; i < OCTAGON_COUNT; i += 1) {
        const faceAngle = (i * Math.PI * 2) / OCTAGON_COUNT;
        const faceRadius = 6.75;
        const fx = Math.cos(faceAngle) * faceRadius;
        const fz = Math.sin(faceAngle) * faceRadius;

        _soltaniyehInstObj.position.set(fx, 8.2, fz);
        _soltaniyehInstObj.rotation.set(0, -faceAngle + Math.PI / 2, 0);
        _soltaniyehInstObj.scale.setScalar(1);
        _soltaniyehInstObj.updateMatrix();
        arches.setMatrixAt(i, _soltaniyehInstObj.matrix);

        _soltaniyehInstObj.position.set(
          Math.cos(faceAngle) * 6.95,
          8.15,
          Math.sin(faceAngle) * 6.95,
        );
        _soltaniyehInstObj.updateMatrix();
        windows.setMatrixAt(i, _soltaniyehInstObj.matrix);
      }
      arches.instanceMatrix.needsUpdate = true;
      windows.instanceMatrix.needsUpdate = true;
      arches.computeBoundingSphere();
      windows.computeBoundingSphere();
    }

    if (ribs) {
      for (let i = 0; i < DOME_RIB_COUNT; i += 1) {
        const angle = (i * Math.PI * 2) / DOME_RIB_COUNT;
        const rMid = 3.25;
        _soltaniyehInstObj.position.set(Math.cos(angle) * rMid, 13.0, Math.sin(angle) * rMid);
        _soltaniyehInstObj.rotation.set(0, -angle, 0.36);
        _soltaniyehInstObj.scale.setScalar(1);
        _soltaniyehInstObj.updateMatrix();
        ribs.setMatrixAt(i, _soltaniyehInstObj.matrix);

        _soltaniyehInstColor.set(i % 2 === 0 ? '#facc15' : '#1d4ed8');
        ribs.setColorAt(i, _soltaniyehInstColor);
      }
      ribs.instanceMatrix.needsUpdate = true;
      if (ribs.instanceColor) {
        ribs.instanceColor.needsUpdate = true;
      }
      ribs.computeBoundingSphere();
    }
  }, []);

  // Deterministic rising turquoise & gold evolution motes
  const moteSeeds = useMemo(() => {
    const seeds: Array<{
      angle: number;
      radius: number;
      baseY: number;
      speed: number;
      phase: number;
      scale: number;
      isGold: boolean;
    }> = [];
    for (let i = 0; i < moteCount; i += 1) {
      const f = (i + 1) * 0.6180339;
      const frac = f - Math.floor(f);
      seeds.push({
        angle: ((i * 2.39996) % (Math.PI * 2)),
        radius: 3.4 + frac * 3.8,
        baseY: 5.5 + (((i * 37) % 100) / 100) * 11.5,
        speed: 0.35 + (((i * 19) % 100) / 100) * 0.45,
        phase: (i * 0.51) % (Math.PI * 2),
        scale: 0.55 + (((i * 29) % 100) / 100) * 0.65,
        isGold: i % 3 === 0,
      });
    }
    return seeds;
  }, [moteCount]);

  useEffect(() => {
    const mesh = evolutionMotesRef.current;
    if (!mesh) return;
    for (let i = 0; i < moteCount; i += 1) {
      const seed = moteSeeds[i];
      _soltaniyehInstColor.set(seed.isGold ? '#facc15' : '#22d3ee');
      mesh.setColorAt(i, _soltaniyehInstColor);

      if (prefersReducedMotion) {
        _soltaniyehInstObj.position.set(
          Math.cos(seed.angle) * seed.radius,
          seed.baseY,
          Math.sin(seed.angle) * seed.radius,
        );
        _soltaniyehInstObj.rotation.set(0, seed.phase, 0);
        _soltaniyehInstObj.scale.setScalar(seed.scale);
        _soltaniyehInstObj.updateMatrix();
        mesh.setMatrixAt(i, _soltaniyehInstObj.matrix);
      }
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [moteCount, moteSeeds, prefersReducedMotion]);

  const modeGlowScale =
    snapshot.domeMode === 'ascended_era_beacon'
      ? 1.28
      : snapshot.domeMode === 'geometric_muqarnas_sanctuary'
        ? 1.08
        : 1.0;
  const tileHealth = Math.max(0.6, 1.0 - (snapshot.tileWeatheringPercent / 100) * 0.4);

  // Strict Zero-Allocation useFrame loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );
    const pulse = prefersReducedMotion
      ? 1
      : 0.92 + Math.sin(t * 2.1) * 0.08;

    if (finialOrbRef.current) {
      if (prefersReducedMotion) {
        finialOrbRef.current.position.y = 19.85;
        finialOrbRef.current.rotation.y = 0;
      } else {
        finialOrbRef.current.position.y = 19.85 + Math.sin(t * 1.4) * 0.09;
        finialOrbRef.current.rotation.y = t * 0.65;
      }
    }

    if (domeTurquoiseMatRef.current) {
      domeTurquoiseMatRef.current.emissiveIntensity =
        (0.22 + clampedNight * 0.65) * modeGlowScale * tileHealth;
    }

    if (finialGoldMatRef.current) {
      finialGoldMatRef.current.emissiveIntensity =
        (0.35 + clampedNight * 1.05) * modeGlowScale * tileHealth;
    }

    if (galleryGlowMatRef.current) {
      galleryGlowMatRef.current.emissiveIntensity =
        (0.45 + clampedNight * 1.45) * modeGlowScale * pulse;
    }

    if (lanternGlowMatRef.current) {
      lanternGlowMatRef.current.emissiveIntensity =
        (0.85 + clampedNight * 1.75) * modeGlowScale * pulse;
    }

    const mesh = evolutionMotesRef.current;
    if (mesh && !prefersReducedMotion) {
      for (let i = 0; i < moteCount; i += 1) {
        const seed = moteSeeds[i];
        const orbitAngle = seed.angle + t * seed.speed * 0.35;
        const bobY = seed.baseY + Math.sin(t * seed.speed + seed.phase) * 0.85;
        const radial = seed.radius + Math.cos(t * 0.6 + seed.phase) * 0.28;
        const moteScale =
          seed.scale * (0.72 + Math.sin(t * 1.8 + seed.phase) * 0.28) * tileHealth;

        _soltaniyehInstObj.position.set(
          Math.cos(orbitAngle) * radial,
          bobY,
          Math.sin(orbitAngle) * radial,
        );
        _soltaniyehInstObj.rotation.set(t * 0.5 + seed.phase, t * 0.7, 0);
        _soltaniyehInstObj.scale.setScalar(Math.max(0.04, moteScale));
        _soltaniyehInstObj.updateMatrix();
        mesh.setMatrixAt(i, _soltaniyehInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = SOLTANIYEH_MODE_PRESETS[snapshot.domeMode];

  const handleOpenDetails = () => {
    if (onSelectSoltaniyeh) {
      onSelectSoltaniyeh();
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
      {/* سکوی سنگی هشت‌ضلعی پلکانی و ورودی تشریفاتی گنبد سلطانیه */}
      <mesh
        geometry={sharedResources.lowerPlinthGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.36, 0]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.upperPlinthGeo}
        material={sharedResources.warmTerracottaMat}
        position={[0, 1.03, 0]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.entranceApronGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.42, 9.8]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.ilkhanidBrickMat}
        position={[0, 0.28, 12.25]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.52, 11.4]}
        receiveShadow
      />

      {/* بدنه هشت‌ضلعی آجری عظیم ایلخانی و طبقه رواق‌های پیرامونی */}
      <mesh
        geometry={sharedResources.lowerOctagonDrumGeo}
        material={sharedResources.ilkhanidBrickMat}
        position={[0, 4.44, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.upperGalleryDrumGeo}
        material={sharedResources.warmTerracottaMat}
        position={[0, 8.72, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.turquoiseCorniceGeo}
        material={sharedResources.domeTurquoiseMat}
        position={[0, 9.95, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.drumCollarGeo}
        material={sharedResources.lapisCobaltMat}
        position={[0, 10.22, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />

      {/* سردر ایوان ورودی جنوبی */}
      <group position={[0, 3.9, 7.35]}>
        <mesh
          geometry={sharedResources.pishtaqFrameGeo}
          material={sharedResources.ilkhanidBrickMat}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.pishtaqRecessGeo}
          material={sharedResources.lapisCobaltMat}
          position={[0, -0.45, 0.48]}
        />
        <mesh
          geometry={sharedResources.pishtaqArchGeo}
          material={sharedResources.domeTurquoiseMat}
          position={[0, 1.32, 0.96]}
        />
      </group>

      {/* ۸ رواق پیرامونی و پنجره‌های نورانی شبانه (InstancedMesh) */}
      <instancedMesh
        ref={galleryArchMeshRef}
        args={[sharedResources.galleryArchGeo, sharedResources.lapisCobaltMat, OCTAGON_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={galleryWindowMeshRef}
        args={[sharedResources.galleryWindowGeo, sharedResources.galleryGlowMat, OCTAGON_COUNT]}
        frustumCulled={false}
      />

      {/* گنبد عظیم فیروزه‌ای دوپوسته (LatheGeometry) و ۱۶ دنده هندسی لاجوردی-طلایی */}
      <mesh
        geometry={sharedResources.turquoiseDomeGeo}
        material={sharedResources.domeTurquoiseMat}
        position={[0, 10.2, 0]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={domeRibsMeshRef}
        args={[sharedResources.domeRibGeo, sharedResources.finialGoldMat, DOME_RIB_COUNT]}
        frustumCulled={false}
      />

      {/* سَرَک طلایی بر فراز گنبد سلطانیه */}
      <mesh
        geometry={sharedResources.finialBaseGeo}
        material={sharedResources.finialGoldMat}
        position={[0, 17.85, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.finialShaftGeo}
        material={sharedResources.finialGoldMat}
        position={[0, 18.95, 0]}
      />
      <mesh
        ref={finialOrbRef}
        geometry={sharedResources.finialOrbGeo}
        material={sharedResources.finialGoldMat}
        position={[0, 19.85, 0]}
      />

      {/* ۸ مناره پیرامونی با طوق فیروزه‌ای و کلاهک طلایی (InstancedMesh) */}
      <instancedMesh
        ref={minaretsShaftRef}
        args={[sharedResources.minaretShaftGeo, sharedResources.ilkhanidBrickMat, OCTAGON_COUNT]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={minaretsCollarRef}
        args={[sharedResources.minaretCollarGeo, sharedResources.domeTurquoiseMat, OCTAGON_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={minaretsCapRef}
        args={[sharedResources.minaretCapGeo, sharedResources.finialGoldMat, OCTAGON_COUNT]}
        frustumCulled={false}
      />

      {/* چهار فانوس سنگی صحن برای نورپردازی شبانه */}
      {LANTERN_ANGLES.map((angle, idx) => (
        <group
          key={`soltaniyeh_lantern_${idx}`}
          position={[Math.cos(angle) * 10.4, 0.72, Math.sin(angle) * 10.4]}
        >
          <mesh
            geometry={sharedResources.lanternPostGeo}
            material={sharedResources.stonePlinthMat}
            position={[0, 0.72, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.lanternOrbGeo}
            material={sharedResources.lanternGlowMat}
            position={[0, 1.62, 0]}
          />
        </group>
      ))}

      {/* ذرات فیروزه‌ای و طلایی صعود تکامل پیرامون گنبد سلطانیه با InstancedMesh */}
      <instancedMesh
        ref={evolutionMotesRef}
        args={[sharedResources.moteGeo, sharedResources.moteMat, moteCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 21.8, 0]} center>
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
              ? 'bg-cyan-950/95 border-amber-300 text-white scale-105 ring-2 ring-cyan-400/50'
              : snapshot.needsTileRestoration
                ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                : 'bg-slate-950/92 border-cyan-400/55 text-slate-100 hover:border-amber-300'
          } min-w-[236px] max-w-[315px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-cyan-500/35 pb-1.5 mb-1.5">
            <span className="text-cyan-200 font-bold text-xs truncate">
              🏛️ گنبد سلطانیه
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">جهش امتیاز تکامل:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              +{snapshot.evolutionScoreBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">تولید انرژی منشأ:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.originEnergyBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">شگفتی معماری:</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              +{snapshot.wonderArchitectureBonusPoints.toLocaleString('fa-IR')} سازه
            </span>
          </div>

          {snapshot.needsTileRestoration && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به مرمت کاشی فیروزه‌ای (
                {snapshot.tileWeatheringPercent.toLocaleString('fa-IR')}٪ فرسایش)
              </span>
            </div>
          )}

          {snapshot.hasIlkhanateStarBridgeSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/40 text-[10px] text-indigo-200 font-medium truncate">
              🔭 زیج و گنبد ایلخانی: مراغه + سلطانیه
            </div>
          )}

          {snapshot.hasImperialVaultDomeSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              🏛️ شکوه طاق و گنبد: طاق کسری + سلطانیه
            </div>
          )}

          {snapshot.hasEternalMonumentChronicleSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] text-cyan-200 font-medium truncate">
              📜 جاودانگی آیین و معماری: بیستون + سلطانیه
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت گنبد سلطانیه و جهش تکامل)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
