/**
 * @file CtesiphonArch3D.tsx
 * @description 3D Monument for Ctesiphon Arch / Eyvan-e Madaen (طاق کسری / ایوان مدائن)
 * (Roadmap 3, Phase 22 — Wave 4: Ancient Ritual & Culture, Milestone 102/200 / 51%).
 * Features:
 * - Wide ceremonial stepped platform grounded via sampleSlopedFoundation.
 * - Authentic Sassanian parabolic great brick vault (ExtrudeGeometry catenary/parabolic profile)
 *   with deep audience hall interior, carved stucco rear apse, and masonry pilasters.
 * - Flanking multi-story blind-arched Sassanian facade wings with light stucco cornices & trims.
 * - Hanging Golden Chain of Justice (زنجیر عدل طلایی) suspended in the great arch threshold
 *   with subtle pendulum sway in useFrame (honoring prefersReducedMotion).
 * - Ceremonial night-lit entrance braziers responding to nightIntensity.
 * - Subtle golden-ochre dust motes drifting across the vault opening via InstancedMesh
 *   (reduced count on medium graphicsQuality).
 * - Interactive Persian WorldHtml badge displaying edict impact %, governance stability %,
 *   justice morale points, vault reinforcement warning, and active monument synergies.
 * - Strict Zero-Allocation useFrame loop and deterministic GPU dispose() cleanup.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  CTESIPHON_ARCH_MODE_PRESETS,
  type CtesiphonArchSnapshot,
} from '../utils/iranShahrCtesiphonEngine';

export interface CtesiphonArch3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: CtesiphonArchSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectCtesiphon?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _ctesiphonInstObj = new THREE.Object3D();
const _ctesiphonInstColor = new THREE.Color();

// Decorative multi-story blind arch columns on the flanking wings
const WING_SIDES: readonly number[] = [-1, 1];
const WING_BAY_OFFSETS: readonly number[] = [-2.25, 0, 2.25];
const WING_TIERS: readonly number[] = [1.8, 4.3, 6.75];

// Entrance ceremonial brazier placements
const BRAZIER_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-5.2, 6.2],
  [5.2, 6.2],
  [-9.8, 3.8],
  [9.8, 3.8],
];

// Royal carpet / stone runner flagstones in the ceremonial forecourt
const FORECOURT_LANTERNS: ReadonlyArray<readonly [number, number]> = [
  [-3.8, 8.8],
  [3.8, 8.8],
];

// Chain links inside the parabolic great vault threshold
const CHAIN_LINK_OFFSETS: readonly number[] = [
  -0.55, -1.15, -1.75, -2.35, -2.95, -3.55, -4.15, -4.75,
];

function createParabolicVaultGeometry(): THREE.ExtrudeGeometry {
  const outerShape = new THREE.Shape();
  const outerHalfW = 6.2;
  const outerTopY = 12.1;
  const innerHalfW = 4.35;
  const innerTopY = 9.95;
  const steps = 20;

  // Outer rectangular masonry shell framing the parabolic vault
  outerShape.moveTo(-outerHalfW, 0);
  outerShape.lineTo(outerHalfW, 0);
  outerShape.lineTo(outerHalfW, outerTopY - 0.8);
  outerShape.quadraticCurveTo(outerHalfW * 0.92, outerTopY, outerHalfW * 0.52, outerTopY);
  outerShape.lineTo(-outerHalfW * 0.52, outerTopY);
  outerShape.quadraticCurveTo(-outerHalfW * 0.92, outerTopY, -outerHalfW, outerTopY - 0.8);
  outerShape.closePath();

  // Inner true catenary-like parabolic arch cutout (Eyvan-e Madaen signature silhouette)
  const archHole = new THREE.Path();
  archHole.moveTo(-innerHalfW, 0);
  for (let i = 0; i <= steps; i += 1) {
    const u = -1 + (2 * i) / steps; // -1 .. +1
    const x = u * innerHalfW;
    // Slight Sassanian catenary stiffness blended with parabola
    const curve = 1 - Math.pow(Math.abs(u), 2.15);
    const y = Math.max(0.02, innerTopY * curve);
    archHole.lineTo(x, y);
  }
  archHole.lineTo(innerHalfW, 0);
  archHole.closePath();
  outerShape.holes.push(archHole);

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 10.6,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 14,
  });
  // Center along Z so vault spans from z=-5.3 to z=+5.3
  geo.translate(0, 0, -5.3);
  geo.computeVertexNormals();
  return geo;
}

function createArchFrameTrimGeometry(): THREE.ExtrudeGeometry {
  const frameShape = new THREE.Shape();
  const outerHalfW = 4.95;
  const outerTopY = 10.65;
  const innerHalfW = 4.32;
  const innerTopY = 9.95;
  const steps = 20;

  frameShape.moveTo(-outerHalfW, 0);
  for (let i = 0; i <= steps; i += 1) {
    const u = -1 + (2 * i) / steps;
    const x = u * outerHalfW;
    const y = Math.max(0, outerTopY * (1 - Math.pow(Math.abs(u), 2.15)));
    frameShape.lineTo(x, y);
  }
  frameShape.lineTo(innerHalfW, 0);
  for (let i = steps; i >= 0; i -= 1) {
    const u = -1 + (2 * i) / steps;
    const x = u * innerHalfW;
    const y = Math.max(0.02, innerTopY * (1 - Math.pow(Math.abs(u), 2.15)));
    frameShape.lineTo(x, y);
  }
  frameShape.closePath();

  const geo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.45,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 1,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.225);
  geo.computeVertexNormals();
  return geo;
}

export const CtesiphonArch3D: React.FC<CtesiphonArch3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectCtesiphon,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const dustMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const chainPivotRef = useRef<THREE.Group | null>(null);
  const flameMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const brazierFlameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const vaultGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const chainGoldMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const dustCount = graphicsQuality === 'medium' ? 16 : 34;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 64, groundY, 12.6, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  const sharedResources = useMemo(() => {
    // Stepped ceremonial Sassanian terrace & forecourt
    const lowerTerraceGeo = new THREE.BoxGeometry(25.6, 0.62, 20.6);
    const upperTerraceGeo = new THREE.BoxGeometry(22.4, 0.48, 14.4);
    const forecourtRunnerGeo = new THREE.BoxGeometry(6.6, 0.14, 11.4);
    const stairStepGeo = new THREE.BoxGeometry(8.2, 0.24, 1.45);
    const royalDaisGeo = new THREE.BoxGeometry(5.6, 0.44, 3.2);
    const throneSeatGeo = new THREE.BoxGeometry(1.75, 1.05, 1.15);
    const throneBackGeo = new THREE.BoxGeometry(1.85, 2.1, 0.34);

    // Signature Sassanian parabolic brick vault & carved stucco arch trim
    const vaultGeo = createParabolicVaultGeometry();
    const archTrimGeo = createArchFrameTrimGeometry();
    const rearWallGeo = new THREE.BoxGeometry(11.4, 10.9, 1.15);
    const crownCorniceGeo = new THREE.BoxGeometry(12.9, 0.56, 11.2);
    const crownParapetGeo = new THREE.BoxGeometry(12.6, 0.42, 0.48);

    // Flanking multi-story blind-arched facade wings (Taq-e Kasra facade rhythm)
    const wingBodyGeo = new THREE.BoxGeometry(7.2, 9.1, 3.1);
    const wingCorniceGeo = new THREE.BoxGeometry(7.65, 0.34, 3.48);
    const wingPilasterGeo = new THREE.BoxGeometry(0.46, 2.15, 0.34);
    const wingBlindArchGeo = new THREE.TorusGeometry(0.76, 0.14, 5, 10, Math.PI);
    const wingNicheBackGeo = new THREE.BoxGeometry(1.42, 1.65, 0.16);
    const wingBaseBandGeo = new THREE.BoxGeometry(7.55, 0.58, 3.42);
    const wingCapCrestGeo = new THREE.BoxGeometry(0.66, 0.52, 0.42);

    // Chain of Justice (زنجیر عدل طلایی) suspended in the great arch threshold
    const chainBracketGeo = new THREE.BoxGeometry(0.85, 0.38, 0.58);
    const chainLinkGeo = new THREE.TorusGeometry(0.16, 0.048, 5, 10);
    const chainBellGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.44, 0.0),
        new THREE.Vector2(0.38, 0.22),
        new THREE.Vector2(0.24, 0.56),
        new THREE.Vector2(0.16, 0.72),
        new THREE.Vector2(0.0, 0.78),
      ],
      10,
    );
    const chainCrownGeo = new THREE.OctahedronGeometry(0.22, 0);

    // Ceremonial entrance braziers & forecourt lanterns
    const brazierStandGeo = new THREE.CylinderGeometry(0.28, 0.44, 1.35, 6);
    const brazierBowlGeo = new THREE.CylinderGeometry(0.56, 0.26, 0.36, 8);
    const brazierFlameGeo = new THREE.ConeGeometry(0.34, 0.96, 6);
    const lanternPostGeo = new THREE.CylinderGeometry(0.12, 0.18, 2.25, 6);
    const lanternHeadGeo = new THREE.OctahedronGeometry(0.34, 0);

    // Subtle interior golden threshold glow strip
    const vaultGlowStripGeo = new THREE.PlaneGeometry(7.6, 8.8);

    // Instanced golden-ochre sunlit dust motes
    const dustParticleGeo = new THREE.OctahedronGeometry(0.085, 0);

    // PBR Materials with strong roughness/metalness contrast (>= 0.25 between adjacent parts)
    const darkBasaltMat = new THREE.MeshStandardMaterial({
      color: '#3c3a37',
      roughness: 0.94,
      metalness: 0.05,
      flatShading: true,
    });
    const madaenBrickMat = new THREE.MeshStandardMaterial({
      color: '#c79763',
      roughness: 0.88,
      metalness: 0.03,
      flatShading: true,
    });
    const agedBrickMat = new THREE.MeshStandardMaterial({
      color: '#a77448',
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const stuccoTrimMat = new THREE.MeshStandardMaterial({
      color: '#ede3ce',
      roughness: 0.62,
      metalness: 0.06,
    });
    const recessedNicheMat = new THREE.MeshStandardMaterial({
      color: '#6b472d',
      roughness: 0.96,
      metalness: 0.02,
    });
    const royalLapisMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.26,
      metalness: 0.32,
    });
    const crimsonCarpetMat = new THREE.MeshStandardMaterial({
      color: '#881337',
      roughness: 0.9,
      metalness: 0.04,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#7c4d25',
      roughness: 0.32,
      metalness: 0.82,
    });
    const chainGoldMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.94,
    });
    const brazierFlameMat = new THREE.MeshStandardMaterial({
      color: '#fdba74',
      emissive: '#f97316',
      emissiveIntensity: 1.55,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const vaultGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dustParticleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f59e0b',
      emissiveIntensity: 1.05,
      roughness: 0.25,
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    });

    return {
      lowerTerraceGeo,
      upperTerraceGeo,
      forecourtRunnerGeo,
      stairStepGeo,
      royalDaisGeo,
      throneSeatGeo,
      throneBackGeo,
      vaultGeo,
      archTrimGeo,
      rearWallGeo,
      crownCorniceGeo,
      crownParapetGeo,
      wingBodyGeo,
      wingCorniceGeo,
      wingPilasterGeo,
      wingBlindArchGeo,
      wingNicheBackGeo,
      wingBaseBandGeo,
      wingCapCrestGeo,
      chainBracketGeo,
      chainLinkGeo,
      chainBellGeo,
      chainCrownGeo,
      brazierStandGeo,
      brazierBowlGeo,
      brazierFlameGeo,
      lanternPostGeo,
      lanternHeadGeo,
      vaultGlowStripGeo,
      dustParticleGeo,
      darkBasaltMat,
      madaenBrickMat,
      agedBrickMat,
      stuccoTrimMat,
      recessedNicheMat,
      royalLapisMat,
      crimsonCarpetMat,
      bronzeMat,
      chainGoldMat,
      brazierFlameMat,
      vaultGlowMat,
      dustParticleMat,
    };
  }, []);

  useEffect(() => {
    brazierFlameMatRef.current = sharedResources.brazierFlameMat;
    vaultGlowMatRef.current = sharedResources.vaultGlowMat;
    chainGoldMatRef.current = sharedResources.chainGoldMat;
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

  // Deterministic golden-ochre dust mote seeds floating across the great vault opening
  const dustSeeds = useMemo(() => {
    const seeds: Array<{
      baseX: number;
      baseY: number;
      baseZ: number;
      phase: number;
      speed: number;
      scale: number;
      isOchre: boolean;
    }> = [];
    for (let i = 0; i < dustCount; i += 1) {
      const f = (i + 1) * 0.6180339;
      const frac = f - Math.floor(f);
      seeds.push({
        baseX: -3.5 + ((i * 29) % 100) / 100 * 7.0,
        baseY: 1.6 + ((i * 43) % 100) / 100 * 6.8,
        baseZ: -2.2 + frac * 7.8,
        phase: (i * 0.37) % (Math.PI * 2),
        speed: 0.35 + ((i * 19) % 100) / 100 * 0.42,
        scale: 0.55 + ((i * 23) % 100) / 100 * 0.72,
        isOchre: i % 3 === 0,
      });
    }
    return seeds;
  }, [dustCount]);

  useEffect(() => {
    const mesh = dustMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < dustCount; i += 1) {
      const seed = dustSeeds[i];
      if (seed.isOchre) {
        _ctesiphonInstColor.set('#f59e0b');
      } else {
        _ctesiphonInstColor.set('#fde68a');
      }
      mesh.setColorAt(i, _ctesiphonInstColor);

      if (prefersReducedMotion) {
        _ctesiphonInstObj.position.set(seed.baseX, seed.baseY, seed.baseZ);
        _ctesiphonInstObj.rotation.set(0, seed.phase, 0);
        _ctesiphonInstObj.scale.setScalar(seed.scale);
        _ctesiphonInstObj.updateMatrix();
        mesh.setMatrixAt(i, _ctesiphonInstObj.matrix);
      }
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [dustCount, dustSeeds, prefersReducedMotion]);

  const modeGlowScale =
    snapshot.archMode === 'imperial_council_decree'
      ? 1.24
      : snapshot.archMode === 'covenant_of_wisdom'
        ? 0.96
        : 1.06;
  const vaultHealth = Math.max(0.6, 1.0 - (snapshot.vaultWearPercent / 100) * 0.4);

  // Strict Zero-Allocation useFrame loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );
    const flicker = prefersReducedMotion
      ? 1
      : 0.93 + Math.sin(t * 7.2) * 0.045 + Math.cos(t * 11.7) * 0.025;

    // Gentle pendulum sway of the Golden Chain of Justice (زنجیر عدل طلایی)
    if (chainPivotRef.current) {
      if (prefersReducedMotion) {
        chainPivotRef.current.rotation.z = 0;
        chainPivotRef.current.rotation.x = 0;
      } else {
        chainPivotRef.current.rotation.z = Math.sin(t * 0.82) * 0.055;
        chainPivotRef.current.rotation.x = Math.cos(t * 0.54) * 0.022;
      }
    }

    if (chainGoldMatRef.current) {
      chainGoldMatRef.current.emissiveIntensity =
        (0.28 + clampedNight * 0.95) * modeGlowScale * vaultHealth;
    }

    if (brazierFlameMatRef.current) {
      brazierFlameMatRef.current.emissiveIntensity =
        (1.15 + clampedNight * 2.1) * modeGlowScale * flicker;
    }

    if (vaultGlowMatRef.current) {
      vaultGlowMatRef.current.emissiveIntensity =
        (0.45 + clampedNight * 1.45) * modeGlowScale * vaultHealth;
      vaultGlowMatRef.current.opacity = Math.min(
        0.34,
        (0.08 + clampedNight * 0.2) * modeGlowScale * vaultHealth,
      );
    }

    if (!prefersReducedMotion) {
      for (let i = 0; i < flameMeshRefs.current.length; i += 1) {
        const flame = flameMeshRefs.current[i];
        if (!flame) continue;
        const fPhase = i * 1.37;
        const sy = 0.92 + Math.sin(t * 8.6 + fPhase) * 0.14;
        const sxz = 0.95 + Math.cos(t * 7.3 + fPhase) * 0.07;
        flame.scale.set(sxz, sy, sxz);
      }
    }

    const mesh = dustMeshRef.current;
    if (mesh && !prefersReducedMotion) {
      for (let i = 0; i < dustCount; i += 1) {
        const seed = dustSeeds[i];
        const driftX = seed.baseX + Math.sin(t * seed.speed + seed.phase) * 0.65;
        const driftY = seed.baseY + Math.cos(t * (seed.speed * 0.72) + seed.phase * 1.3) * 0.55;
        const driftZ = seed.baseZ + Math.sin(t * (seed.speed * 0.48) + seed.phase) * 0.48;
        const pulse = seed.scale * (0.72 + Math.sin(t * 1.6 + seed.phase) * 0.28) * vaultHealth;

        _ctesiphonInstObj.position.set(driftX, driftY, driftZ);
        _ctesiphonInstObj.rotation.set(t * 0.5 + seed.phase, t * 0.65, 0);
        _ctesiphonInstObj.scale.setScalar(Math.max(0.04, pulse));
        _ctesiphonInstObj.updateMatrix();
        mesh.setMatrixAt(i, _ctesiphonInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = CTESIPHON_ARCH_MODE_PRESETS[snapshot.archMode];

  const handleOpenDetails = () => {
    if (onSelectCtesiphon) {
      onSelectCtesiphon();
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
      {/* سکوی تشریفاتی وسیع ساسانی منطبق بر شیب زمین */}
      <mesh
        geometry={sharedResources.lowerTerraceGeo}
        material={sharedResources.darkBasaltMat}
        position={[0, 0.31, 0.9]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.upperTerraceGeo}
        material={sharedResources.stuccoTrimMat}
        position={[0, 0.86, -0.35]}
        receiveShadow
        castShadow
      />
      {/* فرش تشریفاتی سنگ‌فرش سرخ-سفید به سوی تالار بارعام */}
      <mesh
        geometry={sharedResources.forecourtRunnerGeo}
        material={sharedResources.crimsonCarpetMat}
        position={[0, 0.68, 5.2]}
        receiveShadow
      />
      {/* پلکان جنوبی ورودی پیشگاه ایوان مدائن */}
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.stuccoTrimMat}
        position={[0, 0.34, 11.4]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.madaenBrickMat}
        position={[0, 0.56, 10.65]}
        receiveShadow
        castShadow
      />

      {/* مجموعه اصلی طاق کسری (ایوان مدائن) */}
      <group position={[0, 1.1, -0.9]}>
        {/* طاق سهموی عظیم خشتی-آجری بدون قالب */}
        <mesh
          geometry={sharedResources.vaultGeo}
          material={sharedResources.madaenBrickMat}
          position={[0, 0, 0]}
          castShadow
          receiveShadow
        />
        {/* قاب گچ‌بری روشن و حاشیه دهانه بزرگ ایوان */}
        <mesh
          geometry={sharedResources.archTrimGeo}
          material={sharedResources.stuccoTrimMat}
          position={[0, 0, 5.38]}
          castShadow
        />
        {/* هاله گرم طلایی-اخرایی در آستانه تالار بارعام */}
        <mesh
          geometry={sharedResources.vaultGlowStripGeo}
          material={sharedResources.vaultGlowMat}
          position={[0, 4.75, 4.9]}
        />
        {/* دیوار انتهایی تالار بارعام با حاشیه لاجوردی */}
        <mesh
          geometry={sharedResources.rearWallGeo}
          material={sharedResources.agedBrickMat}
          position={[0, 5.45, -5.25]}
          castShadow
          receiveShadow
        />
        {/* تاج و افریز فوقانی طاق کسری */}
        <mesh
          geometry={sharedResources.crownCorniceGeo}
          material={sharedResources.stuccoTrimMat}
          position={[0, 12.15, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.crownParapetGeo}
          material={sharedResources.royalLapisMat}
          position={[0, 12.6, 5.18]}
        />

        {/* جایگاه تخت شاهی دادگری درون تالار بارعام */}
        <group position={[0, 0, -2.85]}>
          <mesh
            geometry={sharedResources.royalDaisGeo}
            material={sharedResources.darkBasaltMat}
            position={[0, 0.22, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.throneSeatGeo}
            material={sharedResources.bronzeMat}
            position={[0, 0.92, -0.35]}
            castShadow
          />
          <mesh
            geometry={sharedResources.throneBackGeo}
            material={sharedResources.royalLapisMat}
            position={[0, 1.52, -0.82]}
            castShadow
          />
        </group>

        {/* زنجیر عدل طلایی آویزان در آستانه ایوان مدائن */}
        <mesh
          geometry={sharedResources.chainBracketGeo}
          material={sharedResources.bronzeMat}
          position={[0, 9.75, 4.35]}
        />
        <group ref={chainPivotRef} position={[0, 9.55, 4.35]}>
          {CHAIN_LINK_OFFSETS.map((ly, idx) => (
            <mesh
              key={`justice_chain_link_${idx}`}
              geometry={sharedResources.chainLinkGeo}
              material={sharedResources.chainGoldMat}
              position={[0, ly, 0]}
              rotation={[0, idx % 2 === 0 ? 0 : Math.PI / 2, 0]}
              castShadow
            />
          ))}
          {/* گوی و زنگوله زرین زنجیر عدل انوشیروان */}
          <mesh
            geometry={sharedResources.chainBellGeo}
            material={sharedResources.chainGoldMat}
            position={[0, -5.75, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.chainCrownGeo}
            material={sharedResources.chainGoldMat}
            position={[0, -4.92, 0]}
          />
        </group>

        {/* دو بال نمای چندطبقه ساسانی با طاق‌نماهای تزئینی در طرفین ایوان */}
        {WING_SIDES.map((side) => (
          <group key={`ctesiphon_wing_${side}`} position={[side * 9.75, 0, 3.35]}>
            {/* بدنه آجری بال نمای ایوان */}
            <mesh
              geometry={sharedResources.wingBodyGeo}
              material={sharedResources.agedBrickMat}
              position={[0, 4.55, 0]}
              castShadow
              receiveShadow
            />
            {/* ازاره سنگی پایین بال */}
            <mesh
              geometry={sharedResources.wingBaseBandGeo}
              material={sharedResources.darkBasaltMat}
              position={[0, 0.29, 0.08]}
              receiveShadow
            />
            {/* افریزها و گچ‌بری روشن بین طبقات */}
            <mesh
              geometry={sharedResources.wingCorniceGeo}
              material={sharedResources.stuccoTrimMat}
              position={[0, 3.12, 0.1]}
              castShadow
            />
            <mesh
              geometry={sharedResources.wingCorniceGeo}
              material={sharedResources.stuccoTrimMat}
              position={[0, 5.64, 0.1]}
              castShadow
            />
            <mesh
              geometry={sharedResources.wingCorniceGeo}
              material={sharedResources.stuccoTrimMat}
              position={[0, 9.18, 0.1]}
              castShadow
            />

            {/* کنگره‌های تاج بالای بال‌ها */}
            {WING_BAY_OFFSETS.map((bx, cIdx) => (
              <mesh
                key={`wing_crest_${side}_${cIdx}`}
                geometry={sharedResources.wingCapCrestGeo}
                material={sharedResources.stuccoTrimMat}
                position={[bx, 9.55, 1.38]}
                castShadow
              />
            ))}

            {/* سه ردیف طاق‌نماهای تزئینی چندطبقه (نشان اصیل نمای طاق کسری) */}
            {WING_TIERS.map((tierY, tIdx) => (
              <group key={`wing_tier_${side}_${tIdx}`} position={[0, tierY, 1.56]}>
                {WING_BAY_OFFSETS.map((bx, bIdx) => (
                  <group key={`wing_bay_${side}_${tIdx}_${bIdx}`} position={[bx, 0, 0]}>
                    <mesh
                      geometry={sharedResources.wingNicheBackGeo}
                      material={sharedResources.recessedNicheMat}
                      position={[0, 0, -0.02]}
                    />
                    <mesh
                      geometry={sharedResources.wingPilasterGeo}
                      material={sharedResources.stuccoTrimMat}
                      position={[-0.86, 0.05, 0.12]}
                      castShadow
                    />
                    <mesh
                      geometry={sharedResources.wingPilasterGeo}
                      material={sharedResources.stuccoTrimMat}
                      position={[0.86, 0.05, 0.12]}
                      castShadow
                    />
                    <mesh
                      geometry={sharedResources.wingBlindArchGeo}
                      material={sharedResources.stuccoTrimMat}
                      position={[0, 0.36, 0.12]}
                    />
                  </group>
                ))}
              </group>
            ))}
          </group>
        ))}
      </group>

      {/* آتشدان‌ها و مشعل‌های تشریفاتی شبانه در پیشگاه ایوان مدائن */}
      {BRAZIER_OFFSETS.map(([bx, bz], idx) => (
        <group key={`ctesiphon_brazier_${idx}`} position={[bx, 0.62, bz]}>
          <mesh
            geometry={sharedResources.brazierStandGeo}
            material={sharedResources.darkBasaltMat}
            position={[0, 0.68, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.brazierBowlGeo}
            material={sharedResources.bronzeMat}
            position={[0, 1.44, 0]}
            castShadow
          />
          <mesh
            ref={(el) => {
              flameMeshRefs.current[idx] = el;
            }}
            geometry={sharedResources.brazierFlameGeo}
            material={sharedResources.brazierFlameMat}
            position={[0, 2.02, 0]}
          />
        </group>
      ))}

      {/* فانوس‌های زرین حاشیه گذرگاه تشریفاتی */}
      {FORECOURT_LANTERNS.map(([lx, lz], idx) => (
        <group key={`ctesiphon_lantern_${idx}`} position={[lx, 0.62, lz]}>
          <mesh
            geometry={sharedResources.lanternPostGeo}
            material={sharedResources.bronzeMat}
            position={[0, 1.12, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.lanternHeadGeo}
            material={sharedResources.chainGoldMat}
            position={[0, 2.42, 0]}
          />
        </group>
      ))}

      {/* ذرات لطیف نور طلایی-اخرایی در دهانه ایوان مدائن با InstancedMesh */}
      <instancedMesh
        ref={dustMeshRef}
        args={[sharedResources.dustParticleGeo, sharedResources.dustParticleMat, dustCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 15.6, 0]} center>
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
              ? 'bg-amber-950/95 border-amber-300 text-white scale-105 ring-2 ring-amber-400/50'
              : snapshot.needsVaultReinforcement
                ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                : 'bg-slate-950/92 border-amber-500/50 text-slate-100 hover:border-amber-300'
          } min-w-[232px] max-w-[310px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/35 pb-1.5 mb-1.5">
            <span className="text-amber-200 font-bold text-xs truncate">
              🏛️ طاق کسری (ایوان مدائن)
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">تقویت احکام شورا:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.edictImpactBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">ثبات حکومت:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              +{snapshot.governanceStabilityPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">رضایت عدالت:</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              +{snapshot.justiceMoraleBonusPoints.toLocaleString('fa-IR')} امتیاز
            </span>
          </div>

          {snapshot.needsVaultReinforcement && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به تحکیم طاق خشتی (
                {snapshot.vaultWearPercent.toLocaleString('fa-IR')}٪ فرسایش)
              </span>
            </div>
          )}

          {snapshot.hasSassanianEmpireSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-400/40 text-[10px] text-orange-200 font-medium truncate">
              🏛️ شکوه ساسانی: آذرگشسب + طاق کسری
            </div>
          )}

          {snapshot.hasRoyalDiplomacySynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              👑 تخت و ایوان: تخت جمشید + طاق کسری
            </div>
          )}

          {snapshot.hasJustScholarsSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] text-emerald-200 font-medium truncate">
              ⚖️ حکمت و داد: جندی‌شاپور + طاق کسری
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت ایوان مدائن و زنجیر عدل)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
