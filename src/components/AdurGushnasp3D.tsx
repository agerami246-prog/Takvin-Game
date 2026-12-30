/**
 * @file AdurGushnasp3D.tsx
 * @description 3D Monument for Adur Gushnasp Fire Temple (آتشکده آذرگشسب)
 * (Roadmap 3, Phase 21 — Wave 4 Opener: Ancient Ritual & Culture).
 * Features:
 * - Stepped stone foundation conforming to terrain via sampleSlopedFoundation beside a sacred turquoise-lapis lake.
 * - Authentic Sasanian Chahar-Taqi (چهارطاقی): 4 massive stone piers, 4 vaulted Sasanian arches,
 *   octagonal squinch drum, and stone-and-brick dome crowned with a golden solar-flame finial.
 * - Central bronze-stone Sasanian fire altar (آتشدان برنزی-سنگی) with radiant eternal flame
 *   growing warmer and brighter at night (nightIntensity).
 * - Low stone sanctuary porticos surrounding the courtyard & rising golden-orange ember particles via InstancedMesh.
 * - Interactive Persian WorldHtml badge showing fire law synergy %, army offense %, origin energy %,
 *   flame tending alert, and active monument synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  ADUR_GUSHNASP_MODE_PRESETS,
  type AdurGushnaspSnapshot,
} from '../utils/iranShahrAdurGushnaspEngine';

export interface AdurGushnasp3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: AdurGushnaspSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectAdurGushnasp?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _adurInstObj = new THREE.Object3D();
const _adurInstColor = new THREE.Color();

// Corner piers of the Sasanian Chahar-Taqi
const CHAHAR_TAQI_PIERS: ReadonlyArray<readonly [number, number]> = [
  [-2.1, -2.1],
  [2.1, -2.1],
  [-2.1, 2.1],
  [2.1, 2.1],
];

// Arch orientations: [x, z, rotY]
const CHAHAR_TAQI_ARCHES: ReadonlyArray<readonly [number, number, number]> = [
  [0, -2.1, 0],
  [0, 2.1, 0],
  [-2.1, 0, Math.PI / 2],
  [2.1, 0, Math.PI / 2],
];

// Surrounding low stone portico columns around the courtyard
const PORTICO_PILLARS: ReadonlyArray<readonly [number, number]> = [
  [-5.2, -4.6],
  [-2.6, -4.6],
  [2.6, -4.6],
  [5.2, -4.6],
  [-5.2, -1.8],
  [-5.2, 1.4],
  [-5.2, 4.4],
  [5.2, -1.8],
  [5.2, 1.4],
  [5.2, 4.4],
];

// Corner ceremonial braziers flanking the terrace steps
const COURTYARD_BRAZIERS: ReadonlyArray<readonly [number, number]> = [
  [-3.8, 4.2],
  [3.8, 4.2],
  [-3.8, -4.0],
  [3.8, -4.0],
];

export const AdurGushnasp3D: React.FC<AdurGushnasp3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectAdurGushnasp,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const emberMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const mainFlameOuterRef = useRef<THREE.Mesh | null>(null);
  const mainFlameInnerRef = useRef<THREE.Mesh | null>(null);
  const flameHaloRef = useRef<THREE.Mesh | null>(null);
  const lakeWaterRef = useRef<THREE.Mesh | null>(null);

  const emberMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const flameOuterMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const flameInnerMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const flameHaloMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const lakeReflectionMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const emberCount = graphicsQuality === 'medium' ? 16 : 32;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 56, groundY, 10.6, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Build Sasanian Chahar-Taqi, sacred lake, fire altar & portico geometries + PBR materials
  const sharedResources = useMemo(() => {
    // Stepped stone terrace & sacred lake basin
    const lowerPlatformGeo = new THREE.BoxGeometry(13.6, 0.65, 13.8);
    const upperPlatformGeo = new THREE.BoxGeometry(11.6, 0.55, 10.8);
    const plinthSlabGeo = new THREE.BoxGeometry(7.2, 0.42, 7.2);
    const stairStepGeo = new THREE.BoxGeometry(4.2, 0.24, 0.85);

    // Sacred turquoise-lapis lake beside the Chahar-Taqi (+Z courtyard edge)
    const lakeRimGeo = new THREE.CylinderGeometry(5.1, 5.5, 0.48, 20);
    const lakeBasinGeo = new THREE.CylinderGeometry(4.75, 4.75, 0.34, 20);
    const lakeWaterGeo = new THREE.CylinderGeometry(4.65, 4.65, 0.14, 20);
    const lakeFlameReflectGeo = new THREE.CircleGeometry(2.6, 18);

    // Chahar-Taqi 4 massive piers, Sasanian arches, squinch drum & dome
    const pierBaseGeo = new THREE.BoxGeometry(1.52, 0.55, 1.52);
    const pierShaftGeo = new THREE.BoxGeometry(1.28, 3.35, 1.28);
    const pierCapitalGeo = new THREE.BoxGeometry(1.48, 0.38, 1.48);
    const archRingGeo = new THREE.TorusGeometry(1.62, 0.34, 8, 14, Math.PI);
    const archSpandrelGeo = new THREE.BoxGeometry(4.25, 0.72, 1.05);
    const squinchDrumGeo = new THREE.CylinderGeometry(2.45, 2.75, 0.92, 8);
    const domeGeo = new THREE.SphereGeometry(2.35, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const finialShaftGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.75, 8);
    const finialOrbGeo = new THREE.OctahedronGeometry(0.26, 0);

    // Surrounding low stone courtyard porticos
    const porticoWallBackGeo = new THREE.BoxGeometry(11.4, 1.95, 0.48);
    const porticoWallSideGeo = new THREE.BoxGeometry(0.48, 1.95, 9.6);
    const porticoPillarGeo = new THREE.CylinderGeometry(0.24, 0.3, 2.05, 8);
    const porticoLintelFrontGeo = new THREE.BoxGeometry(11.6, 0.36, 0.76);
    const porticoLintelSideGeo = new THREE.BoxGeometry(0.76, 0.36, 9.8);

    // Central Sasanian stepped bronze-stone fire altar (آتشدان ساسانی)
    const altarBaseGeo = new THREE.BoxGeometry(1.65, 0.32, 1.65);
    const altarMidBaseGeo = new THREE.BoxGeometry(1.24, 0.28, 1.24);
    const altarPedestalGeo = new THREE.CylinderGeometry(0.36, 0.48, 1.05, 8);
    const altarBowlGeo = new THREE.CylinderGeometry(0.84, 0.44, 0.42, 10);
    const altarEmberBedGeo = new THREE.CylinderGeometry(0.66, 0.66, 0.14, 10);

    // Eternal flame & ceremonial courtyard braziers
    const flameOuterGeo = new THREE.ConeGeometry(0.56, 1.55, 7);
    const flameInnerGeo = new THREE.ConeGeometry(0.31, 1.08, 6);
    const flameHaloGeo = new THREE.SphereGeometry(1.32, 10, 8);
    const brazierStandGeo = new THREE.CylinderGeometry(0.26, 0.36, 0.72, 6);
    const brazierFlameGeo = new THREE.ConeGeometry(0.24, 0.62, 6);

    // Instanced rising golden-orange embers
    const emberParticleGeo = new THREE.OctahedronGeometry(0.11, 0);

    // PBR Materials with >= 0.25 roughness contrast across adjacent surfaces
    const darkBasaltMat = new THREE.MeshStandardMaterial({
      color: '#44403c',
      roughness: 0.94,
      metalness: 0.06,
      flatShading: true,
    });
    const limestoneMat = new THREE.MeshStandardMaterial({
      color: '#d6cbb8',
      roughness: 0.72,
      metalness: 0.04,
    });
    const warmBrickDomeMat = new THREE.MeshStandardMaterial({
      color: '#b46945',
      roughness: 0.86,
      metalness: 0.05,
    });
    const carvedSandstoneMat = new THREE.MeshStandardMaterial({
      color: '#c9a679',
      roughness: 0.78,
      metalness: 0.04,
    });
    const bronzeAltarMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.32,
      metalness: 0.84,
    });
    const goldenFinialMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.32,
      roughness: 0.22,
      metalness: 0.9,
    });
    const sacredLakeMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.9,
    });
    const lakeReflectionMat = new THREE.MeshStandardMaterial({
      color: '#fdba74',
      emissive: '#f97316',
      emissiveIntensity: 0.75,
      roughness: 0.15,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const flameOuterMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#ea580c',
      emissiveIntensity: 1.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const flameInnerMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: 2.05,
      roughness: 0.15,
      toneMapped: false,
    });
    const flameHaloMat = new THREE.MeshStandardMaterial({
      color: '#fed7aa',
      emissive: '#f97316',
      emissiveIntensity: 0.9,
      roughness: 0.3,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      toneMapped: false,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f97316',
      emissiveIntensity: 1.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });

    return {
      lowerPlatformGeo,
      upperPlatformGeo,
      plinthSlabGeo,
      stairStepGeo,
      lakeRimGeo,
      lakeBasinGeo,
      lakeWaterGeo,
      lakeFlameReflectGeo,
      pierBaseGeo,
      pierShaftGeo,
      pierCapitalGeo,
      archRingGeo,
      archSpandrelGeo,
      squinchDrumGeo,
      domeGeo,
      finialShaftGeo,
      finialOrbGeo,
      porticoWallBackGeo,
      porticoWallSideGeo,
      porticoPillarGeo,
      porticoLintelFrontGeo,
      porticoLintelSideGeo,
      altarBaseGeo,
      altarMidBaseGeo,
      altarPedestalGeo,
      altarBowlGeo,
      altarEmberBedGeo,
      flameOuterGeo,
      flameInnerGeo,
      flameHaloGeo,
      brazierStandGeo,
      brazierFlameGeo,
      emberParticleGeo,
      darkBasaltMat,
      limestoneMat,
      warmBrickDomeMat,
      carvedSandstoneMat,
      bronzeAltarMat,
      goldenFinialMat,
      sacredLakeMat,
      lakeReflectionMat,
      flameOuterMat,
      flameInnerMat,
      flameHaloMat,
      emberMat,
    };
  }, []);

  useEffect(() => {
    emberMatRef.current = sharedResources.emberMat;
    flameOuterMatRef.current = sharedResources.flameOuterMat;
    flameInnerMatRef.current = sharedResources.flameInnerMat;
    flameHaloMatRef.current = sharedResources.flameHaloMat;
    lakeReflectionMatRef.current = sharedResources.lakeReflectionMat;
  }, [sharedResources]);

  // Deterministic GPU resource disposal on unmount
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

  // Deterministic ember particle motion seeds (zero Math.random in useFrame)
  const emberSeeds = useMemo(() => {
    const seeds: Array<{
      angle: number;
      radius: number;
      phase: number;
      speed: number;
      maxHeight: number;
      scale: number;
      isGolden: boolean;
    }> = [];
    for (let i = 0; i < emberCount; i += 1) {
      const s = (i + 1) * 1.6180339;
      seeds.push({
        angle: (i / emberCount) * Math.PI * 2 + (s % 1),
        radius: 0.35 + ((i * 29) % 100) / 100 * 1.45,
        phase: (i * 0.37) % 1,
        speed: 0.24 + ((i * 19) % 100) / 100 * 0.26,
        maxHeight: 3.1 + ((i * 23) % 100) / 100 * 2.5,
        scale: 0.65 + ((i * 13) % 100) / 100 * 0.65,
        isGolden: i % 3 !== 0,
      });
    }
    return seeds;
  }, [emberCount]);

  useEffect(() => {
    const mesh = emberMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < emberCount; i += 1) {
      const seed = emberSeeds[i];
      if (seed.isGolden) {
        _adurInstColor.set('#fbbf24');
      } else {
        _adurInstColor.set('#fb7185');
      }
      mesh.setColorAt(i, _adurInstColor);

      if (prefersReducedMotion) {
        const y = 2.85 + seed.phase * seed.maxHeight * 0.7;
        const r = seed.radius * (1 - seed.phase * 0.3);
        _adurInstObj.position.set(
          Math.cos(seed.angle) * r,
          y,
          Math.sin(seed.angle) * r,
        );
        _adurInstObj.rotation.set(seed.angle, seed.phase, 0);
        _adurInstObj.scale.setScalar(seed.scale);
        _adurInstObj.updateMatrix();
        mesh.setMatrixAt(i, _adurInstObj.matrix);
      }
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [emberCount, emberSeeds, prefersReducedMotion]);

  const modeHeatBoost =
    snapshot.templeMode === 'war_hearth_forge'
      ? 1.24
      : snapshot.templeMode === 'lakeside_sanctuary'
        ? 0.9
        : 1.05;

  // Strict Zero-Allocation animation loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );
    const efficiencyGlow = Math.max(0.65, snapshot.efficiencyFactor || 1);

    const flamePulse = prefersReducedMotion
      ? 1
      : 0.92 + Math.sin(t * 7.2) * 0.08 + Math.cos(t * 11.4) * 0.04;

    if (flameOuterMatRef.current) {
      flameOuterMatRef.current.emissiveIntensity =
        (1.05 + clampedNight * 2.35) * modeHeatBoost * efficiencyGlow * flamePulse;
    }
    if (flameInnerMatRef.current) {
      flameInnerMatRef.current.emissiveIntensity =
        (1.45 + clampedNight * 2.55) * modeHeatBoost * efficiencyGlow * flamePulse;
    }
    if (flameHaloMatRef.current) {
      flameHaloMatRef.current.emissiveIntensity =
        (0.55 + clampedNight * 2.05) * modeHeatBoost * flamePulse;
      flameHaloMatRef.current.opacity = Math.min(
        0.55,
        (0.14 + clampedNight * 0.34) * flamePulse,
      );
    }
    if (lakeReflectionMatRef.current) {
      const shimmer = prefersReducedMotion ? 1 : 0.86 + Math.sin(t * 3.4) * 0.14;
      lakeReflectionMatRef.current.emissiveIntensity =
        (0.4 + clampedNight * 1.95) * modeHeatBoost * shimmer;
      lakeReflectionMatRef.current.opacity = Math.min(
        0.72,
        (0.18 + clampedNight * 0.44) * shimmer,
      );
    }
    if (emberMatRef.current) {
      emberMatRef.current.emissiveIntensity =
        (0.85 + clampedNight * 1.85) * modeHeatBoost;
    }

    if (!prefersReducedMotion) {
      if (mainFlameOuterRef.current) {
        const stretch = (1 + Math.sin(t * 6.8) * 0.08) * (snapshot.templeMode === 'war_hearth_forge' ? 1.15 : 1);
        mainFlameOuterRef.current.scale.set(1, stretch, 1);
        mainFlameOuterRef.current.rotation.y = t * 1.1;
      }
      if (mainFlameInnerRef.current) {
        const innerStretch = 1 + Math.cos(t * 8.4) * 0.1;
        mainFlameInnerRef.current.scale.set(1, innerStretch, 1);
        mainFlameInnerRef.current.rotation.y = -t * 1.45;
      }
      if (flameHaloRef.current) {
        const haloScale = 0.96 + Math.sin(t * 4.2) * 0.07 + clampedNight * 0.16;
        flameHaloRef.current.scale.setScalar(haloScale);
      }
      if (lakeWaterRef.current) {
        lakeWaterRef.current.position.y = 0.32 + Math.sin(t * 1.8) * 0.02;
      }

      const mesh = emberMeshRef.current;
      if (mesh) {
        for (let i = 0; i < emberCount; i += 1) {
          const seed = emberSeeds[i];
          const progress = (seed.phase + t * seed.speed) % 1;
          const riseY = 2.65 + progress * seed.maxHeight;
          const spiralAngle = seed.angle + progress * 2.4 + t * 0.45;
          const r = seed.radius * (0.45 + Math.sin(progress * Math.PI) * 0.7);
          const s = seed.scale * (1 - progress * 0.65) * (0.85 + clampedNight * 0.35);

          _adurInstObj.position.set(
            Math.cos(spiralAngle) * r,
            riseY,
            Math.sin(spiralAngle) * r,
          );
          _adurInstObj.rotation.set(t * 1.4 + seed.angle, t * 1.8, progress * Math.PI);
          _adurInstObj.scale.setScalar(Math.max(0.05, s));
          _adurInstObj.updateMatrix();
          mesh.setMatrixAt(i, _adurInstObj.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const activePreset = ADUR_GUSHNASP_MODE_PRESETS[snapshot.templeMode];

  const handleOpenDetails = () => {
    if (onSelectAdurGushnasp) {
      onSelectAdurGushnasp();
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
      {/* سکوی سنگی پلکانی آتشکده */}
      <mesh
        geometry={sharedResources.lowerPlatformGeo}
        material={sharedResources.darkBasaltMat}
        position={[0, 0.32, -0.5]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.upperPlatformGeo}
        material={sharedResources.limestoneMat}
        position={[0, 0.88, -0.4]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.plinthSlabGeo}
        material={sharedResources.carvedSandstoneMat}
        position={[0, 1.32, 0]}
        receiveShadow
        castShadow
      />

      {/* پلکان سنگی ورودی رو به دریاچه مقدس */}
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.limestoneMat}
        position={[0, 0.65, 5.25]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.limestoneMat}
        position={[0, 0.92, 4.55]}
        castShadow
        receiveShadow
      />

      {/* دریاچه/برکه مقدس فیروزه‌ای-لاجوردی در کنار آتشکده (+Z) */}
      <group position={[0, 0.14, 8.95]}>
        <mesh
          geometry={sharedResources.lakeRimGeo}
          material={sharedResources.darkBasaltMat}
          position={[0, 0.18, 0]}
          receiveShadow
          castShadow
        />
        <mesh
          geometry={sharedResources.lakeBasinGeo}
          material={sharedResources.limestoneMat}
          position={[0, 0.16, 0]}
          receiveShadow
        />
        <mesh
          ref={lakeWaterRef}
          geometry={sharedResources.lakeWaterGeo}
          material={sharedResources.sacredLakeMat}
          position={[0, 0.32, 0]}
          receiveShadow
        />
        {/* بازتاب گرم شعله جاودان روی آب دریاچه مقدس */}
        <mesh
          geometry={sharedResources.lakeFlameReflectGeo}
          material={sharedResources.lakeReflectionMat}
          position={[0, 0.41, -1.05]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>

      {/* رواق‌های سنگی کوتاه پیرامون حیاط */}
      <mesh
        geometry={sharedResources.porticoWallBackGeo}
        material={sharedResources.darkBasaltMat}
        position={[0, 2.12, -5.05]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.porticoWallSideGeo}
        material={sharedResources.darkBasaltMat}
        position={[-5.45, 2.12, -0.15]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.porticoWallSideGeo}
        material={sharedResources.darkBasaltMat}
        position={[5.45, 2.12, -0.15]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.porticoLintelFrontGeo}
        material={sharedResources.carvedSandstoneMat}
        position={[0, 3.24, -4.6]}
        castShadow
      />
      <mesh
        geometry={sharedResources.porticoLintelSideGeo}
        material={sharedResources.carvedSandstoneMat}
        position={[-5.2, 3.24, -0.1]}
        castShadow
      />
      <mesh
        geometry={sharedResources.porticoLintelSideGeo}
        material={sharedResources.carvedSandstoneMat}
        position={[5.2, 3.24, -0.1]}
        castShadow
      />
      {PORTICO_PILLARS.map(([px, pz], idx) => (
        <mesh
          key={`portico_pillar_${idx}`}
          geometry={sharedResources.porticoPillarGeo}
          material={sharedResources.limestoneMat}
          position={[px, 2.18, pz]}
          castShadow
          receiveShadow
        />
      ))}

      {/* چهارطاقی ساسانی باشکوه: ۴ پایه مستحکم، طاق‌های هلالی و گنبد سنگی-آجری */}
      {CHAHAR_TAQI_PIERS.map(([px, pz], idx) => (
        <group key={`chahar_pier_${idx}`} position={[px, 1.52, pz]}>
          <mesh
            geometry={sharedResources.pierBaseGeo}
            material={sharedResources.darkBasaltMat}
            position={[0, 0.25, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.pierShaftGeo}
            material={sharedResources.limestoneMat}
            position={[0, 2.12, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.pierCapitalGeo}
            material={sharedResources.carvedSandstoneMat}
            position={[0, 3.92, 0]}
            castShadow
          />
        </group>
      ))}

      {/* ۴ طاق هلالی ساسانی میان جرزها */}
      {CHAHAR_TAQI_ARCHES.map(([ax, az, rotY], idx) => (
        <group key={`chahar_arch_${idx}`} position={[ax, 5.15, az]} rotation={[0, rotY, 0]}>
          <mesh
            geometry={sharedResources.archRingGeo}
            material={sharedResources.warmBrickDomeMat}
            position={[0, 0.12, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.archSpandrelGeo}
            material={sharedResources.carvedSandstoneMat}
            position={[0, 1.58, 0]}
            castShadow
          />
        </group>
      ))}

      {/* طبل گوشواره‌ها و گنبد سنگی-آجری ساسانی بر فراز چهارطاقی */}
      <mesh
        geometry={sharedResources.squinchDrumGeo}
        material={sharedResources.carvedSandstoneMat}
        position={[0, 7.22, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.domeGeo}
        material={sharedResources.warmBrickDomeMat}
        position={[0, 7.62, 0]}
        castShadow
        receiveShadow
      />
      {/* شمسه و نشان زرین فراز گنبد */}
      <mesh
        geometry={sharedResources.finialShaftGeo}
        material={sharedResources.bronzeAltarMat}
        position={[0, 10.12, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.finialOrbGeo}
        material={sharedResources.goldenFinialMat}
        position={[0, 10.62, 0]}
      />

      {/* آتشدان مرکزی برنزی-سنگی و شعله جاودان تابناک */}
      <group position={[0, 1.54, 0]}>
        <mesh
          geometry={sharedResources.altarBaseGeo}
          material={sharedResources.darkBasaltMat}
          position={[0, 0.16, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.altarMidBaseGeo}
          material={sharedResources.limestoneMat}
          position={[0, 0.44, 0]}
          castShadow
        />
        <mesh
          geometry={sharedResources.altarPedestalGeo}
          material={sharedResources.bronzeAltarMat}
          position={[0, 1.05, 0]}
          castShadow
        />
        <mesh
          geometry={sharedResources.altarBowlGeo}
          material={sharedResources.bronzeAltarMat}
          position={[0, 1.66, 0]}
          castShadow
        />
        <mesh
          geometry={sharedResources.altarEmberBedGeo}
          material={sharedResources.emberMat}
          position={[0, 1.84, 0]}
        />

        {/* شعله جاودان دو‌لایه با هاله نورانی */}
        <mesh
          ref={mainFlameOuterRef}
          geometry={sharedResources.flameOuterGeo}
          material={sharedResources.flameOuterMat}
          position={[0, 2.55, 0]}
        />
        <mesh
          ref={mainFlameInnerRef}
          geometry={sharedResources.flameInnerGeo}
          material={sharedResources.flameInnerMat}
          position={[0, 2.42, 0]}
        />
        <mesh
          ref={flameHaloRef}
          geometry={sharedResources.flameHaloGeo}
          material={sharedResources.flameHaloMat}
          position={[0, 2.52, 0]}
        />
      </group>

      {/* چهار آتشدان فرعی گوشه‌های حیاط */}
      {COURTYARD_BRAZIERS.map(([bx, bz], idx) => (
        <group key={`brazier_${idx}`} position={[bx, 1.15, bz]}>
          <mesh
            geometry={sharedResources.brazierStandGeo}
            material={sharedResources.bronzeAltarMat}
            position={[0, 0.36, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.brazierFlameGeo}
            material={sharedResources.flameOuterMat}
            position={[0, 0.94, 0]}
          />
        </group>
      ))}

      {/* ذرات صعودی اخگرهای طلایی-نارنجی با InstancedMesh */}
      <instancedMesh
        ref={emberMeshRef}
        args={[sharedResources.emberParticleGeo, sharedResources.emberMat, emberCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 11.9, 0]} center>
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
          className={`pointer-events-auto select-none px-3.5 py-2.5 rounded-2xl backdrop-blur-md shadow-2xl transition-all duration-200 cursor-pointer border ${
            hovered
              ? 'bg-orange-950/95 border-amber-300 text-white scale-105 ring-2 ring-amber-400/50'
              : snapshot.needsFlameTending
                ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                : 'bg-slate-950/90 border-amber-500/45 text-slate-100 hover:border-amber-300'
          } min-w-[224px] max-w-[305px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 pb-1.5 mb-1.5">
            <span className="text-amber-200 font-bold text-xs truncate">
              🔥 آتشکده آذرگشسب
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">هم‌افزایی قوانین آتش:</span>
            <span className="font-bold text-orange-300 tabular-nums">
              +{snapshot.fireLawSynergyPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">قدرت هجومی ارتش:</span>
            <span className="font-bold text-rose-300 tabular-nums">
              +{snapshot.armyOffenseBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">تولید انرژی مبدأ:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.originEnergyBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {snapshot.needsFlameTending && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/85 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به افروختن و نگهداری شعله (
                {snapshot.emberDepletionPercent.toLocaleString('fa-IR')}٪)
              </span>
            </div>
          )}

          {snapshot.hasAncientSplendorSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              🔥 شکوه ایران باستان: تخت جمشید + آذرگشسب
            </div>
          )}

          {snapshot.hasBladeAndEmberSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/40 text-[10px] text-rose-200 font-medium truncate">
              ⚔️ تیغ و اخگر: دژ الموت + آذرگشسب
            </div>
          )}

          {snapshot.hasStarAndFireSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/40 text-[10px] text-indigo-200 font-medium truncate">
              ✨ اختر و آذر: مراغه + آذرگشسب
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت شعله جاودان و هم‌افزایی آتش)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
