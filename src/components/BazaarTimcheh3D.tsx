/**
 * @file BazaarTimcheh3D.tsx
 * @description 3D Monument for Grand Bazaar & Timcheh (بازار سرپوشیده و تیمچه)
 * (Roadmap 3, Phase 18 — Wave 3: Glory & Defense).
 * Features:
 * - Sloped brick & stone terrace plinth matching terrain via sampleSlopedFoundation.
 * - Covered vaulted brick bazaar corridors (راسته‌های طاق‌دار آجری) with rhythmic arched domes and warm skylights (روشندان).
 * - Central octagonal Timcheh courtyard with a glazed turquoise pool (حوض فیروزه‌ای) and fountain spout.
 * - Recessed shopfront iwans (ایوان‌های حجره‌دار) with colorful textile awnings and brass finials.
 * - Warm night lanterns & shop glow scaling with nightIntensity.
 * - Subtle sunlit dust / lantern motes via InstancedMesh (reduced count on graphicsQuality === 'medium').
 * - Interactive Persian WorldHtml badge displaying trade revenue bonus %, guild cost discount %, congestion status, and active synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { BazaarTimchehSnapshot } from '../utils/iranShahrBazaarTimchehEngine';

export interface BazaarTimcheh3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: BazaarTimchehSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectBazaar?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _bazaarInstObj = new THREE.Object3D();
const _bazaarInstColor = new THREE.Color();

// Dome positions along the 4 vaulted bazaar corridors [x, z, scale]
const BAZAAR_DOME_OFFSETS: readonly [number, number, number][] = [
  // North corridor
  [-3.8, -5.2, 0.92],
  [0, -5.4, 1.18],
  [3.8, -5.2, 0.92],
  // South corridor
  [-3.8, 5.2, 0.92],
  [3.8, 5.2, 0.92],
  // West corridor
  [-5.4, -1.9, 0.88],
  [-5.4, 1.9, 0.88],
  // East corridor
  [5.4, -1.9, 0.88],
  [5.4, 1.9, 0.88],
];

// Corner Timcheh turrets / minor domes [x, z]
const BAZAAR_CORNERS: readonly [number, number][] = [
  [-5.4, -5.2],
  [5.4, -5.2],
  [-5.4, 5.2],
  [5.4, 5.2],
];

// Shop awning positions [x, z, rotY, colorIndex]
const BAZAAR_AWNINGS: readonly [number, number, number, number][] = [
  [-2.6, -3.55, 0, 0],
  [2.6, -3.55, 0, 1],
  [-2.6, 3.55, Math.PI, 2],
  [2.6, 3.55, Math.PI, 0],
  [-3.75, -1.6, Math.PI / 2, 1],
  [-3.75, 1.6, Math.PI / 2, 2],
  [3.75, -1.6, -Math.PI / 2, 2],
  [3.75, 1.6, -Math.PI / 2, 0],
];

// Courtyard lantern positions [x, z]
const BAZAAR_LANTERNS: readonly [number, number][] = [
  [-2.2, -2.2],
  [2.2, -2.2],
  [-2.2, 2.2],
  [2.2, 2.2],
  [-1.2, 3.9],
  [1.2, 3.9],
];

export const BazaarTimcheh3D: React.FC<BazaarTimcheh3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectBazaar,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const fountainRippleRef = useRef<THREE.Mesh | null>(null);
  const awningGroupRef = useRef<THREE.Group | null>(null);
  const lanternGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const skylightGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shopWindowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 12 : 24;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 56, groundY, 11.4, 0.8),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Build composite Iranian Bazaar & Timcheh geometries and PBR materials
  const sharedResources = useMemo(() => {
    // Foundation & courtyard floor
    const plinthGeo = new THREE.BoxGeometry(14.8, 1.1, 14.4);
    const stepGeo = new THREE.BoxGeometry(4.4, 0.42, 1.3);
    const courtyardFloorGeo = new THREE.BoxGeometry(7.8, 0.14, 7.8);

    // Vaulted brick corridors
    const wingLongGeo = new THREE.BoxGeometry(12.6, 2.4, 2.8);
    const wingSideGeo = new THREE.BoxGeometry(2.8, 2.4, 9.6);
    const gateFlankGeo = new THREE.BoxGeometry(4.6, 2.4, 2.8);
    const iwanArchTopGeo = new THREE.BoxGeometry(3.8, 0.85, 2.9);
    const iwanPillarGeo = new THREE.BoxGeometry(0.65, 3.05, 1.05);
    const parapetLongGeo = new THREE.BoxGeometry(12.8, 0.34, 0.32);
    const parapetSideGeo = new THREE.BoxGeometry(0.32, 0.34, 9.8);

    // Domes & skylights (Lathe profile for authentic Persian pointed/bulbous brick dome)
    const domePts = [
      new THREE.Vector2(0.0, 1.35),
      new THREE.Vector2(0.35, 1.24),
      new THREE.Vector2(0.75, 0.98),
      new THREE.Vector2(1.06, 0.56),
      new THREE.Vector2(1.18, 0.12),
      new THREE.Vector2(1.14, 0.0),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 14);
    const domeCollarGeo = new THREE.CylinderGeometry(1.24, 1.28, 0.34, 12);
    const skylightGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.28, 8);
    const finialGeo = new THREE.ConeGeometry(0.11, 0.55, 6);

    // Corner towers
    const cornerBaseGeo = new THREE.BoxGeometry(2.7, 2.75, 2.7);
    const cornerDomeGeo = new THREE.SphereGeometry(0.95, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);

    // Central octagonal Timcheh pool & fountain
    const poolRimGeo = new THREE.CylinderGeometry(2.05, 2.2, 0.34, 8);
    const poolWaterGeo = new THREE.CylinderGeometry(1.78, 1.78, 0.12, 8);
    const fountainSpoutGeo = new THREE.CylinderGeometry(0.16, 0.28, 0.72, 8);
    const rippleRingGeo = new THREE.RingGeometry(0.35, 0.48, 16);

    // Recessed shopfront arches & awnings
    const shopRecessGeo = new THREE.BoxGeometry(1.45, 1.55, 0.22);
    const awningGeo = new THREE.BoxGeometry(1.65, 0.08, 0.85);
    const lanternPostGeo = new THREE.CylinderGeometry(0.05, 0.07, 1.65, 6);
    const lanternGlassGeo = new THREE.OctahedronGeometry(0.2, 0);

    // Instanced sunlit dust / lantern motes
    const moteGeo = new THREE.DodecahedronGeometry(0.11, 0);

    // Materials with >= 0.25 roughness contrast across adjacent architectural elements
    const plinthStoneMat = new THREE.MeshStandardMaterial({
      color: '#6e5c4a',
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const brickWallMat = new THREE.MeshStandardMaterial({
      color: '#c29263',
      roughness: 0.88,
      metalness: 0.04,
    });
    const domeBrickMat = new THREE.MeshStandardMaterial({
      color: '#d4a373',
      roughness: 0.82,
      metalness: 0.06,
    });
    const turquoiseTileMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      roughness: 0.26,
      metalness: 0.22,
    });
    const courtyardMarbleMat = new THREE.MeshStandardMaterial({
      color: '#d6cbb8',
      roughness: 0.56,
      metalness: 0.08,
    });
    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0891b2',
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
    });
    const rippleMat = new THREE.MeshStandardMaterial({
      color: '#a5f3fc',
      emissive: '#67e8f9',
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.24,
      metalness: 0.85,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: '#4a321f',
      roughness: 0.78,
      metalness: 0.05,
    });
    const awningSaffronMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.9,
      metalness: 0.02,
    });
    const awningCrimsonMat = new THREE.MeshStandardMaterial({
      color: '#9f1239',
      roughness: 0.92,
      metalness: 0.02,
    });
    const awningIndigoMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.9,
      metalness: 0.02,
    });
    const skylightGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.1,
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f97316',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      toneMapped: false,
    });
    const shopWindowMat = new THREE.MeshStandardMaterial({
      color: '#451a03',
      emissive: '#d97706',
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.1,
    });
    const moteMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });

    return {
      plinthGeo,
      stepGeo,
      courtyardFloorGeo,
      wingLongGeo,
      wingSideGeo,
      gateFlankGeo,
      iwanArchTopGeo,
      iwanPillarGeo,
      parapetLongGeo,
      parapetSideGeo,
      domeGeo,
      domeCollarGeo,
      skylightGeo,
      finialGeo,
      cornerBaseGeo,
      cornerDomeGeo,
      poolRimGeo,
      poolWaterGeo,
      fountainSpoutGeo,
      rippleRingGeo,
      shopRecessGeo,
      awningGeo,
      lanternPostGeo,
      lanternGlassGeo,
      moteGeo,
      plinthStoneMat,
      brickWallMat,
      domeBrickMat,
      turquoiseTileMat,
      courtyardMarbleMat,
      poolWaterMat,
      rippleMat,
      brassMat,
      darkWoodMat,
      awningSaffronMat,
      awningCrimsonMat,
      awningIndigoMat,
      skylightGlowMat,
      lanternGlowMat,
      shopWindowMat,
      moteMat,
    };
  }, []);

  useEffect(() => {
    lanternGlowMatRef.current = sharedResources.lanternGlowMat;
    skylightGlowMatRef.current = sharedResources.skylightGlowMat;
    shopWindowMatRef.current = sharedResources.shopWindowMat;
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

  // Deterministic seeded mote motion params (no Math.random inside useFrame)
  const particleSeeds = useMemo(() => {
    const list: Array<{
      angle: number;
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
        angle: (s * Math.PI * 2) % (Math.PI * 2),
        radius: 1.4 + ((i * 37) % 100) / 100 * 5.2,
        baseY: 1.6 + ((i * 53) % 100) / 100 * 3.1,
        speed: 0.25 + ((i * 29) % 100) / 100 * 0.35,
        phase: s * 2.1,
        scale: 0.65 + ((i * 19) % 100) / 100 * 0.65,
        warmMix: ((i * 41) % 100) / 100,
      });
    }
    return list;
  }, [particleCount]);

  // Set static per-instance color variation once on mount/change
  useEffect(() => {
    const mesh = particlesMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < particleCount; i++) {
      const mix = particleSeeds[i].warmMix;
      _bazaarInstColor.setRGB(1.0, 0.8 + mix * 0.16, 0.35 + mix * 0.35);
      mesh.setColorAt(i, _bazaarInstColor);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [particleCount, particleSeeds]);

  // Strict Zero-Allocation animation loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(0, Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0));

    // Smooth night lantern / skylight / shop warmth
    const flicker = prefersReducedMotion ? 1 : 0.94 + Math.sin(t * 7.2) * 0.06;
    if (lanternGlowMatRef.current) {
      lanternGlowMatRef.current.emissiveIntensity = (0.75 + clampedNight * 1.45) * flicker;
    }
    if (skylightGlowMatRef.current) {
      skylightGlowMatRef.current.emissiveIntensity = 0.32 + clampedNight * 1.15;
    }
    if (shopWindowMatRef.current) {
      shopWindowMatRef.current.emissiveIntensity = 0.18 + clampedNight * 0.95;
    }

    // Gentle fountain water ripple in central Timcheh courtyard
    if (fountainRippleRef.current && !prefersReducedMotion) {
      const wave = (t * 0.55) % 1;
      const s = 1 + wave * 2.2;
      fountainRippleRef.current.scale.set(s, s, 1);
      sharedResources.rippleMat.opacity = (1 - wave) * 0.48;
    }

    // Subtle fabric awning breeze
    if (awningGroupRef.current && !prefersReducedMotion) {
      awningGroupRef.current.rotation.z = Math.sin(t * 1.9) * 0.012;
    }

    // Sunlit dust / golden lantern motes
    const mesh = particlesMeshRef.current;
    if (mesh) {
      for (let i = 0; i < particleCount; i++) {
        const p = particleSeeds[i];
        const drift = prefersReducedMotion ? 0 : t * p.speed;
        const x = Math.cos(p.angle + drift * 0.28) * p.radius;
        const z = Math.sin(p.angle + drift * 0.28) * p.radius;
        const y = p.baseY + (prefersReducedMotion ? 0 : Math.sin(drift * 1.4 + p.phase) * 0.45);
        _bazaarInstObj.position.set(x, y, z);
        _bazaarInstObj.rotation.set(0, p.angle + drift, 0);
        _bazaarInstObj.scale.setScalar(p.scale * (0.85 + clampedNight * 0.25));
        _bazaarInstObj.updateMatrix();
        mesh.setMatrixAt(i, _bazaarInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const awningMats = [
    sharedResources.awningSaffronMat,
    sharedResources.awningCrimsonMat,
    sharedResources.awningIndigoMat,
  ];

  return (
    <group position={[worldX, foundationSample.floorLocalY, worldZ]}>
      {/* Sloped foundation plinth & entrance steps */}
      <mesh
        geometry={sharedResources.plinthGeo}
        material={sharedResources.plinthStoneMat}
        position={[0, 0.5, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.stepGeo}
        material={sharedResources.courtyardMarbleMat}
        position={[0, 0.22, 7.65]}
        castShadow
        receiveShadow
      />

      {/* Central Timcheh Courtyard Floor (offset Y >= 0.02 to prevent Z-fighting) */}
      <mesh
        geometry={sharedResources.courtyardFloorGeo}
        material={sharedResources.courtyardMarbleMat}
        position={[0, 1.08, 0]}
        receiveShadow
      />

      {/* Vaulted Brick Bazaar Corridors */}
      <group position={[0, 2.25, 0]}>
        {/* North wing */}
        <mesh
          geometry={sharedResources.wingLongGeo}
          material={sharedResources.brickWallMat}
          position={[0, 0, -5.2]}
          castShadow
          receiveShadow
        />
        {/* South wing flanks around main portal */}
        <mesh
          geometry={sharedResources.gateFlankGeo}
          material={sharedResources.brickWallMat}
          position={[-4.0, 0, 5.2]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.gateFlankGeo}
          material={sharedResources.brickWallMat}
          position={[4.0, 0, 5.2]}
          castShadow
          receiveShadow
        />
        {/* Main South Entrance Iwan (سردر ورودی بازار) */}
        <mesh
          geometry={sharedResources.iwanPillarGeo}
          material={sharedResources.turquoiseTileMat}
          position={[-1.65, 0.35, 5.85]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.iwanPillarGeo}
          material={sharedResources.turquoiseTileMat}
          position={[1.65, 0.35, 5.85]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.iwanArchTopGeo}
          material={sharedResources.turquoiseTileMat}
          position={[0, 1.65, 5.65]}
          castShadow
          receiveShadow
        />
        {/* West & East wings */}
        <mesh
          geometry={sharedResources.wingSideGeo}
          material={sharedResources.brickWallMat}
          position={[-5.4, 0, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.wingSideGeo}
          material={sharedResources.brickWallMat}
          position={[5.4, 0, 0]}
          castShadow
          receiveShadow
        />

        {/* Roofline Parapet Trim */}
        <mesh
          geometry={sharedResources.parapetLongGeo}
          material={sharedResources.domeBrickMat}
          position={[0, 1.32, -6.5]}
          castShadow
        />
        <mesh
          geometry={sharedResources.parapetLongGeo}
          material={sharedResources.domeBrickMat}
          position={[0, 1.32, 6.5]}
          castShadow
        />
        <mesh
          geometry={sharedResources.parapetSideGeo}
          material={sharedResources.domeBrickMat}
          position={[-6.7, 1.32, 0]}
          castShadow
        />
        <mesh
          geometry={sharedResources.parapetSideGeo}
          material={sharedResources.domeBrickMat}
          position={[6.7, 1.32, 0]}
          castShadow
        />
      </group>

      {/* Corner Bastions & Turquoise Accent Domes */}
      {BAZAAR_CORNERS.map(([cx, cz], i) => (
        <group key={`corner-${i}`} position={[cx, 2.42, cz]}>
          <mesh
            geometry={sharedResources.cornerBaseGeo}
            material={sharedResources.brickWallMat}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.cornerDomeGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 1.32, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.finialGeo}
            material={sharedResources.brassMat}
            position={[0, 2.42, 0]}
          />
        </group>
      ))}

      {/* Rhythmic Vaulted Brick Domes with Warm Skylights (گنبدها و روشندان‌های بازار) */}
      {BAZAAR_DOME_OFFSETS.map(([dx, dz, scale], i) => (
        <group key={`dome-${i}`} position={[dx, 3.45, dz]} scale={[scale, scale, scale]}>
          <mesh
            geometry={sharedResources.domeCollarGeo}
            material={i === 1 ? sharedResources.turquoiseTileMat : sharedResources.domeBrickMat}
            position={[0, 0.14, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.domeGeo}
            material={i === 1 ? sharedResources.turquoiseTileMat : sharedResources.domeBrickMat}
            position={[0, 0.28, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.skylightGeo}
            material={sharedResources.skylightGlowMat}
            position={[0, 1.62, 0]}
          />
          <mesh
            geometry={sharedResources.finialGeo}
            material={sharedResources.brassMat}
            position={[0, 1.96, 0]}
          />
        </group>
      ))}

      {/* Central Octagonal Turquoise Pool & Fountain */}
      <group position={[0, 1.24, 0]}>
        <mesh
          geometry={sharedResources.poolRimGeo}
          material={sharedResources.turquoiseTileMat}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.poolWaterGeo}
          material={sharedResources.poolWaterMat}
          position={[0, 0.14, 0]}
        />
        <mesh
          geometry={sharedResources.fountainSpoutGeo}
          material={sharedResources.brassMat}
          position={[0, 0.42, 0]}
          castShadow
        />
        <mesh
          ref={fountainRippleRef}
          geometry={sharedResources.rippleRingGeo}
          material={sharedResources.rippleMat}
          position={[0, 0.23, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>

      {/* Recessed Shopfront Iwans & Colorful Awnings (حجره‌ها و سایه‌بان‌ها) */}
      <group ref={awningGroupRef} position={[0, 1.92, 0]}>
        {BAZAAR_AWNINGS.map(([ax, az, rotY, colorIdx], i) => (
          <group key={`awning-${i}`} position={[ax, 0, az]} rotation={[0, rotY, 0]}>
            <mesh
              geometry={sharedResources.shopRecessGeo}
              material={sharedResources.shopWindowMat}
              position={[0, -0.1, -0.18]}
            />
            <mesh
              geometry={sharedResources.awningGeo}
              material={awningMats[colorIdx]}
              position={[0, 0.56, 0.34]}
              rotation={[0.28, 0, 0]}
              castShadow
            />
          </group>
        ))}
      </group>

      {/* Courtyard & Portal Lanterns */}
      {BAZAAR_LANTERNS.map(([lx, lz], i) => (
        <group key={`lantern-${i}`} position={[lx, 1.92, lz]}>
          <mesh
            geometry={sharedResources.lanternPostGeo}
            material={sharedResources.darkWoodMat}
            castShadow
          />
          <mesh
            geometry={sharedResources.lanternGlassGeo}
            material={sharedResources.lanternGlowMat}
            position={[0, 0.92, 0]}
          />
        </group>
      ))}

      {/* Instanced Sunlit Dust & Golden Lantern Motes */}
      <instancedMesh
        ref={particlesMeshRef}
        args={[sharedResources.moteGeo, sharedResources.moteMat, particleCount]}
        frustumCulled={false}
      />

      {/* Interactive Persian World HTML Badge */}
      <WorldHtml position={[0, 7.6, 0]} center>
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (onSelectBazaar) onSelectBazaar();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation();
              if (onSelectBazaar) onSelectBazaar();
            }
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className={`px-3 py-2 rounded-xl cursor-pointer transition-transform duration-200 shadow-xl border text-right select-none ${
            snapshot.needsGuildAudit
              ? 'bg-amber-950/95 border-amber-400 text-amber-100'
              : 'bg-stone-950/92 border-amber-500/45 text-stone-100 hover:border-amber-300'
          } ${hovered ? 'scale-105' : 'scale-100'}`}
          dir="rtl"
          style={{ minWidth: '176px' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-bold text-amber-300 tracking-wide">
              بازار سرپوشیده و تیمچه
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 font-medium">
              {snapshot.bazaarMode === 'guild_balance'
                ? 'تعادل اصناف'
                : snapshot.bazaarMode === 'silk_caravan_boom'
                  ? 'کاروان ابریشم'
                  : 'انبار اصناف'}
            </span>
          </div>

          <div className="space-y-0.5 text-[11px] text-stone-200 font-medium tabular-nums">
            <div>
              درآمد تجاری:{' '}
              <span className="text-amber-300 font-bold">
                +{snapshot.tradeGoldBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>
            <div>
              تخفیف اصناف:{' '}
              <span className="text-cyan-300 font-bold">
                {snapshot.constructionDiscountPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>
            {snapshot.congestionPercent > 0 && (
              <div
                className={`text-[10px] ${
                  snapshot.needsGuildAudit ? 'text-amber-300 font-bold' : 'text-stone-400'
                }`}
              >
                ازدحام راسته‌ها: {snapshot.congestionPercent.toLocaleString('fa-IR')}٪
                {snapshot.needsGuildAudit ? ' (نیاز به ساماندهی)' : ''}
              </div>
            )}
          </div>

          {(snapshot.hasCaravanSecuritySynergy || snapshot.hasVentilationGlorySynergy) && (
            <div className="mt-1 pt-1 border-t border-stone-700/70 text-[10px] text-amber-200 flex flex-wrap gap-1.5">
              {snapshot.hasCaravanSecuritySynergy && (
                <span title="ارگ بم + بازار سرپوشیده">امنیت کاروان</span>
              )}
              {snapshot.hasVentilationGlorySynergy && (
                <span title="تخت جمشید / بادگیرهای یزد + بازار سرپوشیده">
                  تهویه و شکوه
                </span>
              )}
            </div>
          )}
        </div>
      </WorldHtml>
    </group>
  );
};
