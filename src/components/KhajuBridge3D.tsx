/**
 * @file KhajuBridge3D.tsx
 * @description 3D Monument for Khaju Bridge / Si-o-se-pol (پل خواجو / سی‌وسه‌پل)
 * (Roadmap 3, Phase 20 — Wave 3: Glory & Defense Finale).
 * Features:
 * - Sloped riverbank & riverbed foundation matching terrain via sampleSlopedFoundation.
 * - Authentic Safavid two-tier multi-arch brick-and-stone bridge spanning a calm Zayandeh-Rud channel:
 *   - Lower tier: 6 massive stone piers with triangular cutwaters (آب‌شکن‌های مثلثی), 5 vaulted arches,
 *     and adjustable timber/iron water-regulating sluice gates reflecting the active tactical mode.
 *   - Upper tier: arched brick gallery pavilions (رواق‌های قوسی طبقه بالا), stepped bank ramps,
 *     parapets, and central octagonal Safavid Shah-Neshin (شاه‌نشین مرکزی) adorned with turquoise & lapis tiles.
 * - Warm night lanterns under upper arches & shimmering golden water reflections scaling with nightIntensity.
 * - Subtle water-reflection sparkles & riverside fireflies via InstancedMesh (reduced count on medium quality).
 * - Interactive Persian WorldHtml badge displaying flood mitigation %, district mobility %, happiness +,
 *   sluice dredging warning, and active monument synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  KHAJU_BRIDGE_MODE_PRESETS,
  type KhajuBridgeSnapshot,
} from '../utils/iranShahrKhajuBridgeEngine';

export interface KhajuBridge3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: KhajuBridgeSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectKhajuBridge?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _khajuInstObj = new THREE.Object3D();
const _khajuInstColor = new THREE.Color();

// 6 piers across the river channel along X [-7.25, -4.35, -1.45, 1.45, 4.35, 7.25]
const BRIDGE_PIER_XS: readonly number[] = [-7.25, -4.35, -1.45, 1.45, 4.35, 7.25];
// 5 arch bays centered between piers [-5.8, -2.9, 0, 2.9, 5.8]
const BRIDGE_BAY_XS: readonly number[] = [-5.8, -2.9, 0, 2.9, 5.8];
// 10 upper arcade bays (5 bays on north/south promenades)
const UPPER_ARCADE_XS: readonly number[] = [-5.8, -2.9, 2.9, 5.8];

export const KhajuBridge3D: React.FC<KhajuBridge3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectKhajuBridge,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const particleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const waterGlowRef = useRef<THREE.Mesh | null>(null);
  const lanternMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const waterReflectionMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 14 : 28;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 58, groundY, 10.6, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Sluice gate vertical position reflects tactical bridgeMode
  const sluiceGateOffsetY =
    snapshot.bridgeMode === 'floodgate_barrier'
      ? 0.52
      : snapshot.bridgeMode === 'sluice_balance'
        ? 0.88
        : 1.24;

  // Build Safavid two-tier multi-arch bridge geometries & PBR materials
  const sharedResources = useMemo(() => {
    // Riverbed basin, calm river water & stone riverbank embankments
    const riverbedGeo = new THREE.BoxGeometry(19.2, 0.55, 13.4);
    const riverWaterGeo = new THREE.BoxGeometry(17.6, 0.16, 12.2);
    const bankWallGeo = new THREE.BoxGeometry(2.6, 1.55, 12.8);
    const approachRampGeo = new THREE.BoxGeometry(2.3, 0.72, 4.6);

    // Lower tier piers with triangular cutwaters (آب‌شکن مثلثی)
    const pierBodyGeo = new THREE.BoxGeometry(0.95, 2.15, 4.4);
    const cutwaterGeo = new THREE.CylinderGeometry(0.68, 0.74, 2.1, 3);
    const lowerArchLintelGeo = new THREE.BoxGeometry(2.25, 0.58, 4.25);
    const archKeystoneGeo = new THREE.BoxGeometry(0.62, 0.42, 4.35);
    const sluiceGateGeo = new THREE.BoxGeometry(1.92, 1.05, 0.24);

    // Upper tier deck, parapets & arched gallery pavilions
    const deckGeo = new THREE.BoxGeometry(16.8, 0.42, 4.65);
    const parapetGeo = new THREE.BoxGeometry(16.8, 0.34, 0.24);
    const upperPierGeo = new THREE.BoxGeometry(0.56, 1.75, 0.48);
    const upperCorniceGeo = new THREE.BoxGeometry(2.9, 0.44, 0.56);
    const upperRoofBandGeo = new THREE.BoxGeometry(16.9, 0.26, 4.8);

    // Central Octagonal Shah-Neshin Pavilion (شاه‌نشین مرکزی)
    const shahBaseGeo = new THREE.CylinderGeometry(2.15, 2.32, 0.35, 8);
    const shahPillarGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.15, 6);
    const shahTileDrumGeo = new THREE.CylinderGeometry(1.95, 2.08, 0.56, 8);
    const shahDomeGeo = new THREE.SphereGeometry(1.48, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const finialGeo = new THREE.ConeGeometry(0.12, 0.62, 6);

    // Night lanterns & shimmering water reflections beneath arches
    const lanternCordGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6);
    const lanternBodyGeo = new THREE.OctahedronGeometry(0.2, 0);
    const waterReflectionGeo = new THREE.PlaneGeometry(1.75, 4.8);

    // Instanced water reflection motes & riverside fireflies
    const sparkleGeo = new THREE.OctahedronGeometry(0.11, 0);

    // PBR Materials with >= 0.25 roughness contrast across adjacent surfaces
    const riverbedStoneMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const pierTravertineMat = new THREE.MeshStandardMaterial({
      color: '#d6ccb8',
      roughness: 0.68,
      metalness: 0.06,
    });
    const safavidBrickMat = new THREE.MeshStandardMaterial({
      color: '#c98e5b',
      roughness: 0.85,
      metalness: 0.04,
    });
    const warmAdobeMat = new THREE.MeshStandardMaterial({
      color: '#ddb489',
      roughness: 0.82,
      metalness: 0.03,
    });
    const turquoiseTileMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      roughness: 0.22,
      metalness: 0.26,
    });
    const lapisTileMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.24,
      metalness: 0.24,
    });
    const brassFinialMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.2,
      metalness: 0.88,
    });
    const sluiceWoodMat = new THREE.MeshStandardMaterial({
      color: '#4a2c18',
      roughness: 0.78,
      metalness: 0.14,
    });
    const riverWaterMat = new THREE.MeshStandardMaterial({
      color: '#0891b2',
      emissive: '#0e7490',
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.2,
      transparent: true,
      opacity: 0.86,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 1.05,
      roughness: 0.2,
      toneMapped: false,
    });
    const waterReflectionMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.15,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sparkleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fbbf24',
      emissiveIntensity: 0.95,
      roughness: 0.2,
      transparent: true,
      opacity: 0.86,
      toneMapped: false,
    });

    return {
      riverbedGeo,
      riverWaterGeo,
      bankWallGeo,
      approachRampGeo,
      pierBodyGeo,
      cutwaterGeo,
      lowerArchLintelGeo,
      archKeystoneGeo,
      sluiceGateGeo,
      deckGeo,
      parapetGeo,
      upperPierGeo,
      upperCorniceGeo,
      upperRoofBandGeo,
      shahBaseGeo,
      shahPillarGeo,
      shahTileDrumGeo,
      shahDomeGeo,
      finialGeo,
      lanternCordGeo,
      lanternBodyGeo,
      waterReflectionGeo,
      sparkleGeo,
      riverbedStoneMat,
      pierTravertineMat,
      safavidBrickMat,
      warmAdobeMat,
      turquoiseTileMat,
      lapisTileMat,
      brassFinialMat,
      sluiceWoodMat,
      riverWaterMat,
      lanternMat,
      waterReflectionMat,
      sparkleMat,
    };
  }, []);

  useEffect(() => {
    lanternMatRef.current = sharedResources.lanternMat;
    waterReflectionMatRef.current = sharedResources.waterReflectionMat;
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

  // Deterministic particle motion seeds (zero Math.random inside useFrame)
  const particleSeeds = useMemo(() => {
    const seeds: Array<{
      bayIdx: number;
      isFirefly: boolean;
      phase: number;
      speed: number;
      driftZ: number;
      baseY: number;
      scale: number;
    }> = [];
    for (let i = 0; i < particleCount; i += 1) {
      const s = (i + 1) * 1.6180339;
      seeds.push({
        bayIdx: i % BRIDGE_BAY_XS.length,
        isFirefly: i % 2 === 0,
        phase: s * 2.1,
        speed: 0.45 + ((i * 29) % 100) / 100 * 0.55,
        driftZ: (((i * 37) % 100) / 100 - 0.5) * 9.6,
        baseY: i % 2 === 0 ? 1.45 + ((i * 19) % 100) / 100 * 2.9 : 0.72,
        scale: 0.65 + ((i * 17) % 100) / 100 * 0.65,
      });
    }
    return seeds;
  }, [particleCount]);

  useEffect(() => {
    const mesh = particleMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < particleCount; i += 1) {
      const seed = particleSeeds[i];
      if (seed.isFirefly) {
        _khajuInstColor.set('#fde047');
      } else {
        _khajuInstColor.set('#67e8f9');
      }
      mesh.setColorAt(i, _khajuInstColor);

      if (prefersReducedMotion) {
        const bx = BRIDGE_BAY_XS[seed.bayIdx];
        _khajuInstObj.position.set(bx, seed.baseY, seed.driftZ);
        _khajuInstObj.rotation.set(0, seed.phase, 0);
        _khajuInstObj.scale.setScalar(seed.scale);
        _khajuInstObj.updateMatrix();
        mesh.setMatrixAt(i, _khajuInstObj.matrix);
      }
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [particleCount, particleSeeds, prefersReducedMotion]);

  // Strict Zero-Allocation animation loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );

    const lanternPulse = prefersReducedMotion ? 1 : 0.94 + Math.sin(t * 5.2) * 0.06;
    if (lanternMatRef.current) {
      lanternMatRef.current.emissiveIntensity = (0.85 + clampedNight * 1.95) * lanternPulse;
    }
    if (waterReflectionMatRef.current) {
      const shimmer = prefersReducedMotion ? 1 : 0.85 + Math.sin(t * 3.1) * 0.15;
      waterReflectionMatRef.current.emissiveIntensity = (0.45 + clampedNight * 1.75) * shimmer;
      waterReflectionMatRef.current.opacity = Math.min(
        0.78,
        (0.18 + clampedNight * 0.48) * shimmer,
      );
    }
    if (waterGlowRef.current && !prefersReducedMotion) {
      waterGlowRef.current.position.y = 0.62 + Math.sin(t * 1.6) * 0.025;
    }

    const mesh = particleMeshRef.current;
    if (mesh && !prefersReducedMotion) {
      for (let i = 0; i < particleCount; i += 1) {
        const seed = particleSeeds[i];
        const bx = BRIDGE_BAY_XS[seed.bayIdx];
        const swayX = Math.sin(t * seed.speed * 1.8 + seed.phase) * 0.65;
        const flowZ = seed.isFirefly
          ? seed.driftZ + Math.cos(t * seed.speed + seed.phase) * 0.75
          : ((seed.driftZ + t * seed.speed * 1.4 + 5) % 10) - 5;
        const bobY = seed.isFirefly
          ? seed.baseY + Math.sin(t * 1.9 + seed.phase) * 0.35
          : seed.baseY + Math.sin(t * 2.8 + seed.phase) * 0.08;
        const s = seed.scale * (0.75 + clampedNight * 0.35);

        _khajuInstObj.position.set(bx + swayX, bobY, flowZ);
        _khajuInstObj.rotation.set(t * 0.5 + seed.phase, t * 0.7, 0);
        _khajuInstObj.scale.setScalar(s);
        _khajuInstObj.updateMatrix();
        mesh.setMatrixAt(i, _khajuInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = KHAJU_BRIDGE_MODE_PRESETS[snapshot.bridgeMode];

  const handleOpenDetails = () => {
    if (onSelectKhajuBridge) {
      onSelectKhajuBridge();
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
      {/* بستر سنگی رودخانه زاینده‌رود و ساحل‌بندی طرفین */}
      <mesh
        geometry={sharedResources.riverbedGeo}
        material={sharedResources.riverbedStoneMat}
        position={[0, 0.28, 0]}
        receiveShadow
      />
      <mesh
        ref={waterGlowRef}
        geometry={sharedResources.riverWaterGeo}
        material={sharedResources.riverWaterMat}
        position={[0, 0.62, 0]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.bankWallGeo}
        material={sharedResources.pierTravertineMat}
        position={[-9.2, 0.85, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.bankWallGeo}
        material={sharedResources.pierTravertineMat}
        position={[9.2, 0.85, 0]}
        castShadow
        receiveShadow
      />
      {/* پلکان و رمپ ورودی از دو کرانه */}
      <mesh
        geometry={sharedResources.approachRampGeo}
        material={sharedResources.safavidBrickMat}
        position={[-8.85, 1.98, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.approachRampGeo}
        material={sharedResources.safavidBrickMat}
        position={[8.85, 1.98, 0]}
        castShadow
        receiveShadow
      />

      {/* طبقه پایین: ۶ پایه سنگی با آب‌شکن‌های مثلثی خلاف جریان و موافق جریان */}
      {BRIDGE_PIER_XS.map((px, idx) => (
        <group key={`pier_${idx}`} position={[px, 1.62, 0]}>
          <mesh
            geometry={sharedResources.pierBodyGeo}
            material={sharedResources.pierTravertineMat}
            castShadow
            receiveShadow
          />
          {/* آب‌شکن مثلثی شمالی (-Z) */}
          <mesh
            geometry={sharedResources.cutwaterGeo}
            material={sharedResources.pierTravertineMat}
            position={[0, -0.02, -2.42]}
            rotation={[0, Math.PI, 0]}
            castShadow
            receiveShadow
          />
          {/* آب‌شکن مثلثی جنوبی (+Z) */}
          <mesh
            geometry={sharedResources.cutwaterGeo}
            material={sharedResources.pierTravertineMat}
            position={[0, -0.02, 2.42]}
            rotation={[0, 0, 0]}
            castShadow
            receiveShadow
          />
        </group>
      ))}

      {/* ۵ دهانه طاق پایین، دریچه‌های تنظیم آب و بازتاب نور در آب */}
      {BRIDGE_BAY_XS.map((bx, idx) => (
        <group key={`lower_bay_${idx}`} position={[bx, 0, 0]}>
          {/* سردر طاق آجری طبقه اول */}
          <mesh
            geometry={sharedResources.lowerArchLintelGeo}
            material={sharedResources.safavidBrickMat}
            position={[0, 2.42, 0]}
            castShadow
            receiveShadow
          />
          {/* سرطاق کاشی‌کاری‌شده مرکزی دهانه */}
          <mesh
            geometry={sharedResources.archKeystoneGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 2.46, 0]}
          />
          {/* دریچه چوبی-آهنی تنظیم آب در دهانه */}
          <mesh
            geometry={sharedResources.sluiceGateGeo}
            material={sharedResources.sluiceWoodMat}
            position={[0, sluiceGateOffsetY, 0]}
            castShadow
          />
          {/* بازتاب طلایی نور فانوس‌های طاق روی سطح آب */}
          <mesh
            geometry={sharedResources.waterReflectionGeo}
            material={sharedResources.waterReflectionMat}
            position={[0, 0.72, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
        </group>
      ))}

      {/* عرشه اصلی طبقه دوم و جان‌پناه‌های آجری */}
      <mesh
        geometry={sharedResources.deckGeo}
        material={sharedResources.pierTravertineMat}
        position={[0, 2.92, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.parapetGeo}
        material={sharedResources.warmAdobeMat}
        position={[0, 3.28, -2.2]}
        castShadow
      />
      <mesh
        geometry={sharedResources.parapetGeo}
        material={sharedResources.warmAdobeMat}
        position={[0, 3.28, 2.2]}
        castShadow
      />

      {/* رواق‌های قوسی طبقه بالا با فانوس‌های شبانه */}
      {UPPER_ARCADE_XS.map((ax, idx) => (
        <group key={`upper_arcade_${idx}`} position={[ax, 3.14, 0]}>
          {/* جرزهای شمالی و جنوبی رواق */}
          <mesh
            geometry={sharedResources.upperPierGeo}
            material={sharedResources.safavidBrickMat}
            position={[-1.08, 0.88, -1.96]}
            castShadow
          />
          <mesh
            geometry={sharedResources.upperPierGeo}
            material={sharedResources.safavidBrickMat}
            position={[1.08, 0.88, -1.96]}
            castShadow
          />
          <mesh
            geometry={sharedResources.upperPierGeo}
            material={sharedResources.safavidBrickMat}
            position={[-1.08, 0.88, 1.96]}
            castShadow
          />
          <mesh
            geometry={sharedResources.upperPierGeo}
            material={sharedResources.safavidBrickMat}
            position={[1.08, 0.88, 1.96]}
            castShadow
          />
          {/* تاج قوسی کاشی‌کاری‌شده */}
          <mesh
            geometry={sharedResources.upperCorniceGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 1.92, -1.96]}
            castShadow
          />
          <mesh
            geometry={sharedResources.upperCorniceGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 1.92, 1.96]}
            castShadow
          />
          {/* فانوس گرم آویخته از رواق */}
          <mesh
            geometry={sharedResources.lanternCordGeo}
            material={sharedResources.sluiceWoodMat}
            position={[0, 1.56, 0]}
          />
          <mesh
            geometry={sharedResources.lanternBodyGeo}
            material={sharedResources.lanternMat}
            position={[0, 1.32, 0]}
          />
        </group>
      ))}

      {/* پیشانی سرتاسری بام طبقه بالا */}
      <mesh
        geometry={sharedResources.upperRoofBandGeo}
        material={sharedResources.warmAdobeMat}
        position={[0, 5.26, 0]}
        castShadow
        receiveShadow
      />

      {/* شاه‌نشین مرکزی با کاشی‌کاری فیروزه‌ای-لاجوردی */}
      <group position={[0, 3.16, 0]}>
        <mesh
          geometry={sharedResources.shahBaseGeo}
          material={sharedResources.pierTravertineMat}
          position={[0, 0.16, 0]}
          receiveShadow
        />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((pIdx) => {
          const ang = (pIdx / 8) * Math.PI * 2;
          return (
            <mesh
              key={`shah_pillar_${pIdx}`}
              geometry={sharedResources.shahPillarGeo}
              material={sharedResources.safavidBrickMat}
              position={[Math.cos(ang) * 1.72, 1.24, Math.sin(ang) * 1.72]}
              castShadow
            />
          );
        })}
        {/* طبل کاشی‌کاری فیروزه‌ای و لاجوردی */}
        <mesh
          geometry={sharedResources.shahTileDrumGeo}
          material={sharedResources.lapisTileMat}
          position={[0, 2.52, 0]}
          castShadow
        />
        {/* گنبد فیروزه‌ای شاه‌نشین */}
        <mesh
          geometry={sharedResources.shahDomeGeo}
          material={sharedResources.turquoiseTileMat}
          position={[0, 2.74, 0]}
          castShadow
        />
        {/* گل‌دسته برنجی فراز شاه‌نشین */}
        <mesh
          geometry={sharedResources.finialGeo}
          material={sharedResources.brassFinialMat}
          position={[0, 3.92, 0]}
        />
        {/* فانوس مرکزی شاه‌نشین */}
        <mesh
          geometry={sharedResources.lanternBodyGeo}
          material={sharedResources.lanternMat}
          position={[0, 1.72, 0]}
          scale={[1.25, 1.25, 1.25]}
        />
      </group>

      {/* ذرات بازتاب نور آب و شب‌تاب‌های حاشیه زاینده‌رود با InstancedMesh */}
      <instancedMesh
        ref={particleMeshRef}
        args={[sharedResources.sparkleGeo, sharedResources.sparkleMat, particleCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 8.6, 0]} center>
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
              ? 'bg-cyan-950/95 border-cyan-300 text-white scale-105 ring-2 ring-cyan-400/50'
              : snapshot.needsSluiceDredging
                ? 'bg-amber-950/95 border-amber-400 text-amber-100'
                : 'bg-slate-950/90 border-cyan-500/45 text-slate-100 hover:border-cyan-300'
          } min-w-[216px] max-w-[295px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-cyan-500/30 pb-1.5 mb-1.5">
            <span className="text-cyan-200 font-bold text-xs truncate">
              🌉 پل خواجو / سی‌وسه‌پل
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">مهار سیلاب و بحران:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              {snapshot.floodMitigationPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">اتصال محله‌ها:</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              +{snapshot.districtMobilityBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">نشاط شهروندان:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.happinessBonusPoints.toLocaleString('fa-IR')}
            </span>
          </div>

          {snapshot.needsSluiceDredging && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/85 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به لایروبی دریچه‌ها (
                {snapshot.sluiceSiltPercent.toLocaleString('fa-IR')}٪)
              </span>
            </div>
          )}

          {snapshot.hasRiverMasterySynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-400/40 text-[10px] text-teal-200 font-medium truncate">
              🌊 مهندسی آب: شوشتر + پل خواجو
            </div>
          )}

          {snapshot.hasRiversideGardenSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] text-emerald-200 font-medium truncate">
              🌿 چهارباغ و زاینده‌رود: پاسارگاد + پل خواجو
            </div>
          )}

          {snapshot.hasSafavidCapitalSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              🏛️ نگین صفوی: بازار + کاروانسرا + پل خواجو
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت دریچه‌ها و تفرجگاه پل)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
