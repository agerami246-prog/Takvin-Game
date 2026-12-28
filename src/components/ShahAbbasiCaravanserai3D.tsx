/**
 * @file ShahAbbasiCaravanserai3D.tsx
 * @description 3D Monument for Shah Abbasi Caravanserai (کاروانسرای شاه‌عباسی)
 * (Roadmap 3, Phase 19 — Wave 3: Glory & Defense).
 * Features:
 * - Sloped brick & stone foundation matching terrain via sampleSlopedFoundation.
 * - Authentic Safavid rectangular four-iwan (چهارایوانی) plan with tall entrance portal (سردر مرتفع),
 *   turquoise tile accents, and four corner bastion towers (برجک‌های پشتیبان).
 * - Wide central paved courtyard with an octagonal glazed turquoise pool (حوض هشت‌ضلعی فیروزه‌ای),
 *   recessed vaulted perimeter chambers (حجره‌های طاق‌دار), and caravan loading dock (بارانداز کاروان).
 * - Warm glowing torches and lanterns scaling with nightIntensity across all four iwans and portal.
 * - Subtle rising amber embers / night lantern motes via InstancedMesh (reduced count on medium quality).
 * - Interactive Persian WorldHtml badge displaying trade discount %, rare traveler/rumor %,
 *   provisions restock warning, and active monument synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { CaravanseraiSnapshot } from '../utils/iranShahrCaravanseraiEngine';

export interface ShahAbbasiCaravanserai3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: CaravanseraiSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectCaravanserai?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _caravanInstObj = new THREE.Object3D();
const _caravanInstColor = new THREE.Color();

// Four corner cylindrical bastion towers [x, z]
const CARAVAN_TOWERS: readonly [number, number][] = [
  [-6.8, -5.8],
  [6.8, -5.8],
  [-6.8, 5.8],
  [6.8, 5.8],
];

// Recessed perimeter chamber arches along inner courtyard [x, z, rotY]
const CARAVAN_CHAMBERS: readonly [number, number, number][] = [
  // North inner wall
  [-3.8, -4.45, 0],
  [-2.1, -4.45, 0],
  [2.1, -4.45, 0],
  [3.8, -4.45, 0],
  // South inner wall
  [-3.8, 4.45, Math.PI],
  [-2.1, 4.45, Math.PI],
  [2.1, 4.45, Math.PI],
  [3.8, 4.45, Math.PI],
  // West inner wall
  [-5.45, -2.5, Math.PI / 2],
  [-5.45, 2.5, Math.PI / 2],
  // East inner wall
  [5.45, -2.5, -Math.PI / 2],
  [5.45, 2.5, -Math.PI / 2],
];

// Torches & warm night lanterns flanking the 4 iwans and main entrance portal [x, z]
const CARAVAN_TORCHES: readonly [number, number][] = [
  [-1.65, 7.25],
  [1.65, 7.25],
  [-1.35, -3.9],
  [1.35, -3.9],
  [-4.95, -1.2],
  [-4.95, 1.2],
  [4.95, -1.2],
  [4.95, 1.2],
  [-1.35, 3.9],
  [1.35, 3.9],
];

// Caravan loading dock cargo bundles outside the portal [x, z, rotY, colorIdx]
const CARAVAN_CARGO: readonly [number, number, number, number][] = [
  [-3.8, 7.4, 0.25, 0],
  [-4.7, 7.8, -0.4, 1],
  [3.9, 7.5, -0.18, 2],
  [4.9, 7.9, 0.35, 0],
];

export const ShahAbbasiCaravanserai3D: React.FC<ShahAbbasiCaravanserai3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectCaravanserai,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const emberMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const fountainRippleRef = useRef<THREE.Mesh | null>(null);
  const torchFlameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const chamberGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 14 : 28;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 56, groundY, 12.2, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Build composite Safavid caravanserai geometries and PBR materials
  const sharedResources = useMemo(() => {
    // Foundation plinth, entrance steps & wide courtyard floor
    const plinthGeo = new THREE.BoxGeometry(15.8, 1.15, 13.8);
    const frontDockGeo = new THREE.BoxGeometry(12.2, 0.42, 2.2);
    const stepGeo = new THREE.BoxGeometry(3.8, 0.36, 1.25);
    const courtyardFloorGeo = new THREE.BoxGeometry(10.6, 0.14, 8.6);
    const pathwayGeo = new THREE.BoxGeometry(2.4, 0.16, 8.7);
    const crossPathGeo = new THREE.BoxGeometry(10.7, 0.16, 2.0);

    // Outer vaulted perimeter wings (rectangular 4-iwan enclosure)
    const northWingGeo = new THREE.BoxGeometry(13.6, 2.5, 2.2);
    const southFlankGeo = new THREE.BoxGeometry(4.9, 2.5, 2.2);
    const sideWingGeo = new THREE.BoxGeometry(2.2, 2.5, 9.8);
    const parapetLongGeo = new THREE.BoxGeometry(13.8, 0.32, 0.28);
    const parapetSideGeo = new THREE.BoxGeometry(0.28, 0.32, 10.0);

    // Grand Safavid South Entrance Portal (سردر مرتفع)
    const portalPillarGeo = new THREE.BoxGeometry(0.88, 4.45, 2.7);
    const portalLintelGeo = new THREE.BoxGeometry(4.4, 1.25, 2.75);
    const portalCrownGeo = new THREE.BoxGeometry(4.65, 0.36, 2.88);
    const portalGateGeo = new THREE.BoxGeometry(2.25, 2.65, 0.26);
    const portalArchPanelGeo = new THREE.BoxGeometry(2.4, 0.65, 0.32);

    // Secondary iwans (North, East, West)
    const iwanPillarGeo = new THREE.BoxGeometry(0.55, 3.35, 1.35);
    const iwanTopGeo = new THREE.BoxGeometry(2.9, 0.95, 1.4);

    // Four corner bastion towers (برجک‌های گوشه)
    const towerShaftGeo = new THREE.CylinderGeometry(1.12, 1.32, 3.9, 10);
    const towerRingGeo = new THREE.CylinderGeometry(1.24, 1.18, 0.32, 10);
    const towerDomeGeo = new THREE.SphereGeometry(0.88, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const finialGeo = new THREE.ConeGeometry(0.11, 0.55, 6);

    // Recessed vaulted chambers (حجره‌ها)
    const chamberArchGeo = new THREE.BoxGeometry(1.22, 1.5, 0.22);
    const chamberFrameGeo = new THREE.BoxGeometry(1.42, 0.24, 0.3);

    // Central octagonal turquoise pool (حوض هشت‌ضلعی فیروزه‌ای)
    const poolBaseGeo = new THREE.CylinderGeometry(2.28, 2.46, 0.24, 8);
    const poolRimGeo = new THREE.CylinderGeometry(2.05, 2.15, 0.36, 8);
    const poolWaterGeo = new THREE.CylinderGeometry(1.76, 1.76, 0.14, 8);
    const spoutGeo = new THREE.CylinderGeometry(0.15, 0.28, 0.68, 8);
    const rippleRingGeo = new THREE.RingGeometry(0.32, 0.44, 16);

    // Caravan loading dock cargo & spice bales
    const baleGeo = new THREE.BoxGeometry(0.95, 0.62, 0.72);
    const jarGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.24, 0.04),
        new THREE.Vector2(0.34, 0.34),
        new THREE.Vector2(0.2, 0.62),
        new THREE.Vector2(0.16, 0.74),
      ],
      10,
    );

    // Torches & lanterns
    const torchStandGeo = new THREE.CylinderGeometry(0.06, 0.1, 1.85, 6);
    const torchBowlGeo = new THREE.CylinderGeometry(0.22, 0.12, 0.24, 8);
    const torchFlameGeo = new THREE.OctahedronGeometry(0.19, 0);

    // Instanced floating embers & warm night motes
    const emberGeo = new THREE.DodecahedronGeometry(0.095, 0);

    // PBR Materials with >= 0.25 roughness contrast across adjacent surfaces
    const stonePlinthMat = new THREE.MeshStandardMaterial({
      color: '#6b5a49',
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const brickWallMat = new THREE.MeshStandardMaterial({
      color: '#c99364',
      roughness: 0.86,
      metalness: 0.04,
    });
    const warmAdobeMat = new THREE.MeshStandardMaterial({
      color: '#d9aa7e',
      roughness: 0.88,
      metalness: 0.02,
    });
    const courtyardStoneMat = new THREE.MeshStandardMaterial({
      color: '#d4c6b0',
      roughness: 0.58,
      metalness: 0.06,
    });
    const pathBrickMat = new THREE.MeshStandardMaterial({
      color: '#b07b50',
      roughness: 0.84,
      metalness: 0.04,
    });
    const turquoiseTileMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      roughness: 0.24,
      metalness: 0.24,
    });
    const lapisTileMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.28,
      metalness: 0.22,
    });
    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0891b2',
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
    });
    const rippleMat = new THREE.MeshStandardMaterial({
      color: '#a5f3fc',
      emissive: '#67e8f9',
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: '#432818',
      roughness: 0.78,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.22,
      metalness: 0.86,
    });
    const cargoSaffronMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.92,
      metalness: 0.02,
    });
    const cargoCrimsonMat = new THREE.MeshStandardMaterial({
      color: '#881337',
      roughness: 0.92,
      metalness: 0.02,
    });
    const cargoIndigoMat = new THREE.MeshStandardMaterial({
      color: '#1e40af',
      roughness: 0.9,
      metalness: 0.02,
    });
    const chamberGlowMat = new THREE.MeshStandardMaterial({
      color: '#3b1d06',
      emissive: '#d97706',
      emissiveIntensity: 0.3,
      roughness: 0.35,
      metalness: 0.08,
    });
    const torchFlameMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f97316',
      emissiveIntensity: 1.0,
      roughness: 0.18,
      toneMapped: false,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#fb923c',
      emissiveIntensity: 0.92,
      roughness: 0.22,
      transparent: true,
      opacity: 0.84,
      toneMapped: false,
    });

    return {
      plinthGeo,
      frontDockGeo,
      stepGeo,
      courtyardFloorGeo,
      pathwayGeo,
      crossPathGeo,
      northWingGeo,
      southFlankGeo,
      sideWingGeo,
      parapetLongGeo,
      parapetSideGeo,
      portalPillarGeo,
      portalLintelGeo,
      portalCrownGeo,
      portalGateGeo,
      portalArchPanelGeo,
      iwanPillarGeo,
      iwanTopGeo,
      towerShaftGeo,
      towerRingGeo,
      towerDomeGeo,
      finialGeo,
      chamberArchGeo,
      chamberFrameGeo,
      poolBaseGeo,
      poolRimGeo,
      poolWaterGeo,
      spoutGeo,
      rippleRingGeo,
      baleGeo,
      jarGeo,
      torchStandGeo,
      torchBowlGeo,
      torchFlameGeo,
      emberGeo,
      stonePlinthMat,
      brickWallMat,
      warmAdobeMat,
      courtyardStoneMat,
      pathBrickMat,
      turquoiseTileMat,
      lapisTileMat,
      poolWaterMat,
      rippleMat,
      darkWoodMat,
      brassMat,
      cargoSaffronMat,
      cargoCrimsonMat,
      cargoIndigoMat,
      chamberGlowMat,
      torchFlameMat,
      emberMat,
    };
  }, []);

  useEffect(() => {
    torchFlameMatRef.current = sharedResources.torchFlameMat;
    chamberGlowMatRef.current = sharedResources.chamberGlowMat;
  }, [sharedResources]);

  // Deterministic GPU cleanup on unmount
  useEffect(() => {
    return () => {
      Object.values(sharedResources).forEach((res) => {
        if (res && typeof (res as THREE.BufferGeometry).dispose === 'function') {
          (res as THREE.BufferGeometry).dispose();
        }
      });
    };
  }, [sharedResources]);

  // Deterministic ember motion seeds (no Math.random inside useFrame)
  const emberSeeds = useMemo(() => {
    const list: Array<{
      anchorIdx: number;
      offsetAngle: number;
      radius: number;
      baseY: number;
      speed: number;
      phase: number;
      scale: number;
      warmMix: number;
    }> = [];
    for (let i = 0; i < particleCount; i++) {
      const s = (i + 1) * 1.6180339;
      list.push({
        anchorIdx: i % CARAVAN_TORCHES.length,
        offsetAngle: (s * Math.PI * 2) % (Math.PI * 2),
        radius: 0.14 + ((i * 23) % 100) / 100 * 0.48,
        baseY: 2.35 + ((i * 47) % 100) / 100 * 1.85,
        speed: 0.45 + ((i * 31) % 100) / 100 * 0.55,
        phase: s * 1.9,
        scale: 0.65 + ((i * 17) % 100) / 100 * 0.65,
        warmMix: ((i * 43) % 100) / 100,
      });
    }
    return list;
  }, [particleCount]);

  useEffect(() => {
    const mesh = emberMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < particleCount; i++) {
      const mix = emberSeeds[i].warmMix;
      _caravanInstColor.setRGB(1.0, 0.72 + mix * 0.22, 0.26 + mix * 0.34);
      mesh.setColorAt(i, _caravanInstColor);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [particleCount, emberSeeds]);

  // Strict Zero-Allocation animation loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );

    // Smooth torch flame flicker & warm chamber illumination
    const flicker = prefersReducedMotion ? 1 : 0.92 + Math.sin(t * 8.4) * 0.08;
    if (torchFlameMatRef.current) {
      torchFlameMatRef.current.emissiveIntensity = (0.85 + clampedNight * 1.65) * flicker;
    }
    if (chamberGlowMatRef.current) {
      chamberGlowMatRef.current.emissiveIntensity = 0.2 + clampedNight * 1.05;
    }

    // Gentle expanding ripple inside the central octagonal turquoise pool
    if (fountainRippleRef.current && !prefersReducedMotion) {
      const wave = (t * 0.5) % 1;
      const s = 1 + wave * 2.15;
      fountainRippleRef.current.scale.set(s, s, 1);
      sharedResources.rippleMat.opacity = (1 - wave) * 0.46;
    }

    // Rising warm torch embers & night lantern sparks
    const mesh = emberMeshRef.current;
    if (mesh) {
      for (let i = 0; i < particleCount; i++) {
        const p = emberSeeds[i];
        const anchor = CARAVAN_TORCHES[p.anchorIdx];
        const rise = prefersReducedMotion ? 0 : ((t * p.speed + p.phase) % 1) * 1.6;
        const sway = prefersReducedMotion ? 0 : Math.sin(t * 2.1 + p.phase) * 0.18;
        const x = anchor[0] + Math.cos(p.offsetAngle) * p.radius + sway;
        const z = anchor[1] + Math.sin(p.offsetAngle) * p.radius + sway * 0.7;
        const y = p.baseY + rise;
        const fadeScale = prefersReducedMotion ? p.scale : p.scale * (1.0 - rise / 2.2);
        _caravanInstObj.position.set(x, y, z);
        _caravanInstObj.rotation.set(0, p.offsetAngle + rise, 0);
        _caravanInstObj.scale.setScalar(
          Math.max(0.2, fadeScale * (0.8 + clampedNight * 0.35)),
        );
        _caravanInstObj.updateMatrix();
        mesh.setMatrixAt(i, _caravanInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const cargoMats = [
    sharedResources.cargoSaffronMat,
    sharedResources.cargoCrimsonMat,
    sharedResources.cargoIndigoMat,
  ];

  return (
    <group position={[worldX, foundationSample.floorLocalY, worldZ]}>
      {/* Sloped foundation plinth & caravan loading dock apron */}
      <mesh
        geometry={sharedResources.plinthGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.52, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.frontDockGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.21, 7.65]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.stepGeo}
        material={sharedResources.courtyardStoneMat}
        position={[0, 0.26, 8.35]}
        castShadow
        receiveShadow
      />

      {/* Central Courtyard Paving & Axial Pathways (Y offset prevents Z-fighting) */}
      <mesh
        geometry={sharedResources.courtyardFloorGeo}
        material={sharedResources.courtyardStoneMat}
        position={[0, 1.12, 0]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.pathwayGeo}
        material={sharedResources.pathBrickMat}
        position={[0, 1.16, 0]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.crossPathGeo}
        material={sharedResources.pathBrickMat}
        position={[0, 1.16, 0]}
        receiveShadow
      />

      {/* Four-Iwan Rectangular Brick Enclosure */}
      <group position={[0, 2.34, 0]}>
        {/* North wing */}
        <mesh
          geometry={sharedResources.northWingGeo}
          material={sharedResources.brickWallMat}
          position={[0, 0, -5.6]}
          castShadow
          receiveShadow
        />
        {/* South flanks surrounding the grand portal */}
        <mesh
          geometry={sharedResources.southFlankGeo}
          material={sharedResources.brickWallMat}
          position={[-4.35, 0, 5.6]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.southFlankGeo}
          material={sharedResources.brickWallMat}
          position={[4.35, 0, 5.6]}
          castShadow
          receiveShadow
        />
        {/* West & East wings */}
        <mesh
          geometry={sharedResources.sideWingGeo}
          material={sharedResources.brickWallMat}
          position={[-6.55, 0, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.sideWingGeo}
          material={sharedResources.brickWallMat}
          position={[6.55, 0, 0]}
          castShadow
          receiveShadow
        />

        {/* Roofline Parapet Trim */}
        <mesh
          geometry={sharedResources.parapetLongGeo}
          material={sharedResources.warmAdobeMat}
          position={[0, 1.38, -6.65]}
          castShadow
        />
        <mesh
          geometry={sharedResources.parapetLongGeo}
          material={sharedResources.warmAdobeMat}
          position={[0, 1.38, 6.65]}
          castShadow
        />
        <mesh
          geometry={sharedResources.parapetSideGeo}
          material={sharedResources.warmAdobeMat}
          position={[-7.6, 1.38, 0]}
          castShadow
        />
        <mesh
          geometry={sharedResources.parapetSideGeo}
          material={sharedResources.warmAdobeMat}
          position={[7.6, 1.38, 0]}
          castShadow
        />

        {/* Grand Safavid South Entrance Portal (سردر مرتفع شاه‌عباسی) */}
        <group position={[0, 0.92, 5.95]}>
          <mesh
            geometry={sharedResources.portalPillarGeo}
            material={sharedResources.brickWallMat}
            position={[-1.72, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.portalPillarGeo}
            material={sharedResources.brickWallMat}
            position={[1.72, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.portalLintelGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 1.62, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.portalCrownGeo}
            material={sharedResources.lapisTileMat}
            position={[0, 2.34, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.portalArchPanelGeo}
            material={sharedResources.warmAdobeMat}
            position={[0, 0.85, 1.24]}
          />
          <mesh
            geometry={sharedResources.portalGateGeo}
            material={sharedResources.darkWoodMat}
            position={[0, -0.82, 0.96]}
            castShadow
          />
          <mesh
            geometry={sharedResources.finialGeo}
            material={sharedResources.brassMat}
            position={[0, 2.75, 0]}
          />
        </group>

        {/* North Secondary Iwan */}
        <group position={[0, 0.42, -4.65]}>
          <mesh
            geometry={sharedResources.iwanPillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[-1.2, 0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanPillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[1.2, 0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanTopGeo}
            material={sharedResources.lapisTileMat}
            position={[0, 1.28, 0]}
            castShadow
          />
        </group>

        {/* West Secondary Iwan */}
        <group position={[-5.45, 0.42, 0]} rotation={[0, Math.PI / 2, 0]}>
          <mesh
            geometry={sharedResources.iwanPillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[-1.2, 0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanPillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[1.2, 0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanTopGeo}
            material={sharedResources.lapisTileMat}
            position={[0, 1.28, 0]}
            castShadow
          />
        </group>

        {/* East Secondary Iwan */}
        <group position={[5.45, 0.42, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh
            geometry={sharedResources.iwanPillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[-1.2, 0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanPillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[1.2, 0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanTopGeo}
            material={sharedResources.lapisTileMat}
            position={[0, 1.28, 0]}
            castShadow
          />
        </group>
      </group>

      {/* Four Corner Bastion Towers (برجک‌های پشتیبان گوشه) */}
      {CARAVAN_TOWERS.map(([tx, tz], i) => (
        <group key={`tower-${i}`} position={[tx, 2.85, tz]}>
          <mesh
            geometry={sharedResources.towerShaftGeo}
            material={sharedResources.warmAdobeMat}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.towerRingGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 1.88, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.towerDomeGeo}
            material={sharedResources.brickWallMat}
            position={[0, 2.02, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.finialGeo}
            material={sharedResources.brassMat}
            position={[0, 3.06, 0]}
          />
        </group>
      ))}

      {/* Recessed Vaulted Perimeter Chambers (حجره‌های طاق‌دار پیرامونی) */}
      {CARAVAN_CHAMBERS.map(([cx, cz, rotY], i) => (
        <group key={`chamber-${i}`} position={[cx, 1.98, cz]} rotation={[0, rotY, 0]}>
          <mesh
            geometry={sharedResources.chamberArchGeo}
            material={sharedResources.chamberGlowMat}
          />
          <mesh
            geometry={sharedResources.chamberFrameGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 0.82, 0.04]}
          />
        </group>
      ))}

      {/* Central Octagonal Turquoise Pool & Fountain (حوض هشت‌ضلعی فیروزه‌ای) */}
      <group position={[0, 1.28, 0]}>
        <mesh
          geometry={sharedResources.poolBaseGeo}
          material={sharedResources.courtyardStoneMat}
          position={[0, -0.06, 0]}
          receiveShadow
        />
        <mesh
          geometry={sharedResources.poolRimGeo}
          material={sharedResources.turquoiseTileMat}
          position={[0, 0.14, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.poolWaterGeo}
          material={sharedResources.poolWaterMat}
          position={[0, 0.28, 0]}
        />
        <mesh
          geometry={sharedResources.spoutGeo}
          material={sharedResources.brassMat}
          position={[0, 0.54, 0]}
          castShadow
        />
        <mesh
          ref={fountainRippleRef}
          geometry={sharedResources.rippleRingGeo}
          material={sharedResources.rippleMat}
          position={[0, 0.37, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>

      {/* Caravan Loading Dock Cargo Bales & Ceramic Amphoras (بارانداز کاروان) */}
      {CARAVAN_CARGO.map(([cx, cz, rotY, colorIdx], i) => (
        <group key={`cargo-${i}`} position={[cx, 0.72, cz]} rotation={[0, rotY, 0]}>
          <mesh
            geometry={sharedResources.baleGeo}
            material={cargoMats[colorIdx]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.jarGeo}
            material={sharedResources.warmAdobeMat}
            position={[0.68, -0.3, 0.16]}
            castShadow
          />
        </group>
      ))}

      {/* Warm Night Torches & Lanterns Flanking All Four Iwans */}
      {CARAVAN_TORCHES.map(([lx, lz], i) => (
        <group key={`torch-${i}`} position={[lx, 1.92, lz]}>
          <mesh
            geometry={sharedResources.torchStandGeo}
            material={sharedResources.darkWoodMat}
            castShadow
          />
          <mesh
            geometry={sharedResources.torchBowlGeo}
            material={sharedResources.brassMat}
            position={[0, 0.96, 0]}
          />
          <mesh
            geometry={sharedResources.torchFlameGeo}
            material={sharedResources.torchFlameMat}
            position={[0, 1.24, 0]}
          />
        </group>
      ))}

      {/* Instanced Floating Embers & Night Lantern Sparkles */}
      <instancedMesh
        ref={emberMeshRef}
        args={[sharedResources.emberGeo, sharedResources.emberMat, particleCount]}
        frustumCulled={false}
      />

      {/* Interactive Persian World HTML Badge */}
      <WorldHtml position={[0, 8.1, 0]} center>
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (onSelectCaravanserai) onSelectCaravanserai();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation();
              if (onSelectCaravanserai) onSelectCaravanserai();
            }
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className={`px-3 py-2 rounded-xl cursor-pointer transition-transform duration-200 shadow-xl border text-right select-none ${
            snapshot.needsProvisionsRestock
              ? 'bg-amber-950/95 border-amber-400 text-amber-100'
              : 'bg-stone-950/92 border-cyan-500/45 text-stone-100 hover:border-cyan-300'
          } ${hovered ? 'scale-105' : 'scale-100'}`}
          dir="rtl"
          style={{ minWidth: '184px' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-bold text-amber-300 tracking-wide">
              کاروانسرای شاه‌عباسی
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 font-medium">
              {snapshot.caravanseraiMode === 'silk_road_inn'
                ? 'راه ابریشم'
                : snapshot.caravanseraiMode === 'merchant_caravan_hub'
                  ? 'بازرگانان'
                  : 'محفل راویان'}
            </span>
          </div>

          <div className="space-y-0.5 text-[11px] text-stone-200 font-medium tabular-nums">
            <div>
              تخفیف مبادلات:{' '}
              <span className="text-cyan-300 font-bold">
                {snapshot.tradeDiscountPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>
            <div>
              مسافران نادر و شایعات:{' '}
              <span className="text-amber-300 font-bold">
                +{snapshot.rareTravelerBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>
            {snapshot.provisionsDepletionPercent > 0 && (
              <div
                className={`text-[10px] ${
                  snapshot.needsProvisionsRestock
                    ? 'text-amber-300 font-bold'
                    : 'text-stone-400'
                }`}
              >
                افت تدارکات: {snapshot.provisionsDepletionPercent.toLocaleString('fa-IR')}٪
                {snapshot.needsProvisionsRestock ? ' (نیاز به تأمین)' : ''}
              </div>
            )}
          </div>

          {(snapshot.hasSilkRoadNetworkSynergy ||
            snapshot.hasSafeDesertRouteSynergy ||
            snapshot.hasRumorIntelSynergy) && (
            <div className="mt-1 pt-1 border-t border-stone-700/70 text-[10px] text-amber-200 flex flex-wrap gap-1.5">
              {snapshot.hasSilkRoadNetworkSynergy && (
                <span title="بازار سرپوشیده + کاروانسرا">شاهراه ابریشم</span>
              )}
              {snapshot.hasSafeDesertRouteSynergy && (
                <span title="ارگ بم + کاروانسرا">کاروان امن کویر</span>
              )}
              {snapshot.hasRumorIntelSynergy && (
                <span title="دژ الموت + کاروانسرا">شبکه خبررسانی</span>
              )}
            </div>
          )}
        </div>
      </WorldHtml>
    </group>
  );
};
