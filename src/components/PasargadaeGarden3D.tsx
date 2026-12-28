/**
 * @file PasargadaeGarden3D.tsx
 * @description 3D Monument for Pasargadae and Persian Garden (Roadmap 3, Phase 9 — [جشنواره]).
 * Features:
 * - Stepped stone foundation plinth with sampleSlopedFoundation for accurate terrain conform.
 * - Stepped stone tomb of Cyrus (6 stone tiers + chamber + gabled stone roof).
 * - Central octagonal turquoise basin and 4 intersecting water channels (symmetric Chahar-Bagh).
 * - 4 lush garden quadrants with low stone curbs.
 * - 16 stylized tall cypress trees rendered via InstancedMesh.
 * - Serenity light and blossom particles rendered via InstancedMesh.
 * - WorldHtml Persian badge with morale, growth rate, vitality, and active synergy badges.
 * - Zero-allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  PASARGADAE_GARDEN_PRESETS,
  type PasargadaeSnapshot,
} from '../utils/iranShahrPasargadaeEngine';

export interface PasargadaeGarden3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: PasargadaeSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectPasargadae?: () => void;
}

const _pasargadaeInstObj = new THREE.Object3D();

// ۱۶ درخت سرو بلندقامت استایلیزه در ۴ راستای متقارن چهارباغ
const CYPRESS_OFFSETS: ReadonlyArray<{ x: number; z: number; scale: number; rotY: number }> = [
  // سمت شمال‌شرق
  { x: 2.1, z: -1.8, scale: 1.05, rotY: 0.2 },
  { x: 3.5, z: -1.8, scale: 0.98, rotY: 0.8 },
  { x: 2.1, z: -3.2, scale: 1.02, rotY: 1.4 },
  { x: 3.5, z: -3.2, scale: 0.95, rotY: 2.1 },
  // سمت شمال‌غرب
  { x: -2.1, z: -1.8, scale: 1.03, rotY: 0.5 },
  { x: -3.5, z: -1.8, scale: 0.97, rotY: 1.1 },
  { x: -2.1, z: -3.2, scale: 1.01, rotY: 1.7 },
  { x: -3.5, z: -3.2, scale: 0.96, rotY: 2.5 },
  // سمت جنوب‌شرق
  { x: 2.1, z: 1.8, scale: 1.02, rotY: 0.3 },
  { x: 3.5, z: 1.8, scale: 0.99, rotY: 0.9 },
  { x: 2.1, z: 3.2, scale: 1.04, rotY: 1.5 },
  { x: 3.5, z: 3.2, scale: 0.94, rotY: 2.3 },
  // سمت جنوب‌غرب
  { x: -2.1, z: 1.8, scale: 1.01, rotY: 0.4 },
  { x: -3.5, z: 1.8, scale: 0.96, rotY: 1.2 },
  { x: -2.1, z: 3.2, scale: 1.03, rotY: 1.9 },
  { x: -3.5, z: 3.2, scale: 0.95, rotY: 2.7 },
];

export const PasargadaeGarden3D: React.FC<PasargadaeGarden3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectPasargadae,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cypressMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cypressTrunksMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const centralWaterRef = useRef<THREE.Mesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 12 : 24;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 52, groundY, 11.0, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // پیش‌تخصیص هندسه‌ها و متریال‌های اشتراکی با آزادسازی قطعی در unmount
  const sharedResources = useMemo(() => {
    // ذرات لطیف نور و شکوفه آرامش
    const particleGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const particleMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#eab308',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.82,
    });

    // سکوی سنگی پایه
    const basePlinthGeo = new THREE.BoxGeometry(11.8, 0.36, 11.8);
    const gardenEarthGeo = new THREE.BoxGeometry(11.2, 0.12, 11.2);

    // آرامگاه سنگی پاسارگاد (۶ پله سنگی + اتاقک + سقف شیروانی)
    const step1Geo = new THREE.BoxGeometry(4.2, 0.22, 3.4);
    const step2Geo = new THREE.BoxGeometry(3.7, 0.22, 2.9);
    const step3Geo = new THREE.BoxGeometry(3.2, 0.22, 2.4);
    const step4Geo = new THREE.BoxGeometry(2.7, 0.22, 1.9);
    const step5Geo = new THREE.BoxGeometry(2.3, 0.22, 1.5);
    const step6Geo = new THREE.BoxGeometry(1.9, 0.22, 1.2);
    const chamberGeo = new THREE.BoxGeometry(1.6, 1.1, 1.0);
    const tombRoofGeo = new THREE.CylinderGeometry(0.72, 0.72, 1.05, 3);
    const tombDoorGeo = new THREE.BoxGeometry(0.34, 0.52, 0.08);

    // حوضچه مرکزی هشت‌ضلعی و جوی‌های آب
    const basinStoneGeo = new THREE.CylinderGeometry(1.4, 1.6, 0.32, 8);
    const basinWaterGeo = new THREE.CircleGeometry(1.28, 8);
    const canalStoneGeo = new THREE.BoxGeometry(0.72, 0.24, 3.8);
    const canalWaterGeo = new THREE.PlaneGeometry(0.48, 3.75);

    // ۴ باغچه سبز پیرامونی
    const quadrantPlotGeo = new THREE.BoxGeometry(4.2, 0.18, 4.2);

    // درخت سرو (شاخ و برگ مخروطی کشیده + تنه)
    const cypressConeGeo = new THREE.ConeGeometry(0.52, 2.8, 7);
    const cypressTrunkGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.6, 6);

    // متریال‌ها
    const stoneLimestoneMat = new THREE.MeshStandardMaterial({
      color: '#d6c7a1',
      roughness: 0.88,
      metalness: 0.06,
    });
    const stoneDarkPlinthMat = new THREE.MeshStandardMaterial({
      color: '#8c7b64',
      roughness: 0.94,
      metalness: 0.04,
    });
    const chamberInteriorMat = new THREE.MeshBasicMaterial({
      color: '#1e1b18',
    });
    const gardenTurfMat = new THREE.MeshStandardMaterial({
      color: '#15803d',
      emissive: '#14532d',
      emissiveIntensity: 0.18,
      roughness: 0.85,
      metalness: 0.05,
    });
    const turquoiseWaterMat = new THREE.MeshStandardMaterial({
      color: '#0891b2',
      emissive: '#06b6d4',
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.3,
      transparent: true,
      opacity: 0.92,
    });
    const cypressFoliageMat = new THREE.MeshStandardMaterial({
      color: '#14532d',
      emissive: '#052e16',
      emissiveIntensity: 0.15,
      roughness: 0.82,
      metalness: 0.04,
    });
    const cypressTrunkMat = new THREE.MeshStandardMaterial({
      color: '#5c3a21',
      roughness: 0.92,
    });

    return {
      particleGeo,
      particleMat,
      basePlinthGeo,
      gardenEarthGeo,
      step1Geo,
      step2Geo,
      step3Geo,
      step4Geo,
      step5Geo,
      step6Geo,
      chamberGeo,
      tombRoofGeo,
      tombDoorGeo,
      basinStoneGeo,
      basinWaterGeo,
      canalStoneGeo,
      canalWaterGeo,
      quadrantPlotGeo,
      cypressConeGeo,
      cypressTrunkGeo,
      stoneLimestoneMat,
      stoneDarkPlinthMat,
      chamberInteriorMat,
      gardenTurfMat,
      turquoiseWaterMat,
      cypressFoliageMat,
      cypressTrunkMat,
    };
  }, []);

  // آزادسازی قطعی ۱۰۰٪ منابع GPU در unmount
  useEffect(() => {
    return () => {
      sharedResources.particleGeo.dispose();
      sharedResources.particleMat.dispose();
      sharedResources.basePlinthGeo.dispose();
      sharedResources.gardenEarthGeo.dispose();
      sharedResources.step1Geo.dispose();
      sharedResources.step2Geo.dispose();
      sharedResources.step3Geo.dispose();
      sharedResources.step4Geo.dispose();
      sharedResources.step5Geo.dispose();
      sharedResources.step6Geo.dispose();
      sharedResources.chamberGeo.dispose();
      sharedResources.tombRoofGeo.dispose();
      sharedResources.tombDoorGeo.dispose();
      sharedResources.basinStoneGeo.dispose();
      sharedResources.basinWaterGeo.dispose();
      sharedResources.canalStoneGeo.dispose();
      sharedResources.canalWaterGeo.dispose();
      sharedResources.quadrantPlotGeo.dispose();
      sharedResources.cypressConeGeo.dispose();
      sharedResources.cypressTrunkGeo.dispose();
      sharedResources.stoneLimestoneMat.dispose();
      sharedResources.stoneDarkPlinthMat.dispose();
      sharedResources.chamberInteriorMat.dispose();
      sharedResources.gardenTurfMat.dispose();
      sharedResources.turquoiseWaterMat.dispose();
      sharedResources.cypressFoliageMat.dispose();
      sharedResources.cypressTrunkMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // تنظیم شدت درخشش شبانه آب و ذرات
  useEffect(() => {
    sharedResources.particleMat.emissiveIntensity = 0.75 + nightIntensity * 0.7;
    sharedResources.turquoiseWaterMat.emissiveIntensity = 0.4 + nightIntensity * 0.55;
  }, [nightIntensity, sharedResources]);

  // تنظیم درختان سرو در InstancedMesh هنگام بارگذاری
  useEffect(() => {
    const foliageMesh = cypressMeshRef.current;
    const trunksMesh = cypressTrunksMeshRef.current;
    if (!foliageMesh || !trunksMesh) return;

    for (let i = 0; i < CYPRESS_OFFSETS.length; i += 1) {
      const c = CYPRESS_OFFSETS[i];
      // شاخ و برگ مخروطی
      _pasargadaeInstObj.position.set(c.x, 1.7 * c.scale, c.z);
      _pasargadaeInstObj.rotation.set(0, c.rotY, 0);
      _pasargadaeInstObj.scale.set(c.scale, c.scale, c.scale);
      _pasargadaeInstObj.updateMatrix();
      foliageMesh.setMatrixAt(i, _pasargadaeInstObj.matrix);

      // تنه چوبی
      _pasargadaeInstObj.position.set(c.x, 0.3 * c.scale, c.z);
      _pasargadaeInstObj.rotation.set(0, c.rotY, 0);
      _pasargadaeInstObj.scale.set(c.scale, c.scale, c.scale);
      _pasargadaeInstObj.updateMatrix();
      trunksMesh.setMatrixAt(i, _pasargadaeInstObj.matrix);
    }
    foliageMesh.instanceMatrix.needsUpdate = true;
    trunksMesh.instanceMatrix.needsUpdate = true;
  }, [sharedResources]);

  // دانه‌های قطعی برای ذرات نور و شکوفه آرامش
  const particleSeeds = useMemo(() => {
    return Array.from({ length: particleCount }, (_, i) => {
      const angle = (i / particleCount) * Math.PI * 2;
      const radius = 1.0 + ((i * 7) % 5) * 0.6;
      const speed = 0.6 + ((i * 3) % 4) * 0.15;
      const phase = (i / particleCount) * 1.0;
      const scale = 0.8 + ((i * 5) % 3) * 0.25;
      return { angle, radius, speed, phase, scale };
    });
  }, [particleCount]);

  useFrame((state, delta) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (worldX - fx) ** 2 + (worldZ - fz) ** 2;
    const maxDistSq = graphicsQuality === 'medium' ? 950 * 950 : 1400 * 1400;
    const showRoot = distSq <= maxDistSq;

    if (rootRef.current && rootRef.current.visible !== showRoot) {
      rootRef.current.visible = showRoot;
    }
    if (!showRoot) return;

    const t = state.clock.elapsedTime;

    // پالس ظریف آب فیروزه‌ای حوضچه مرکزی (Zero-Allocation)
    if (!prefersReducedMotion && centralWaterRef.current) {
      const pulse = 1 + Math.sin(t * 2.2) * 0.025;
      centralWaterRef.current.scale.set(pulse, pulse, 1);
    }

    // چرخش و صعود ذرات شکوفه و نور آرامش (Zero-Allocation)
    const pMesh = particlesMeshRef.current;
    if (pMesh) {
      const efficiency = Math.max(0.6, snapshot.efficiencyFactor || 1);
      for (let i = 0; i < particleSeeds.length; i += 1) {
        const seed = particleSeeds[i];
        const cycle = prefersReducedMotion
          ? seed.phase
          : (t * seed.speed * efficiency + seed.phase) % 1;
        const currentAngle = seed.angle + (prefersReducedMotion ? 0 : t * 0.2 * seed.speed);
        const px = Math.cos(currentAngle) * seed.radius;
        const pz = Math.sin(currentAngle) * seed.radius;
        const py = 0.4 + cycle * 2.2;
        const s = (1 - cycle * 0.45) * seed.scale;

        _pasargadaeInstObj.position.set(px, py, pz);
        _pasargadaeInstObj.rotation.set(cycle * Math.PI, cycle * Math.PI * 2, 0);
        _pasargadaeInstObj.scale.set(s, s, s);
        _pasargadaeInstObj.updateMatrix();
        pMesh.setMatrixAt(i, _pasargadaeInstObj.matrix);
      }
      pMesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (!snapshot.isConstructed) {
    return null;
  }

  const preset = PASARGADAE_GARDEN_PRESETS[snapshot.gardenMode];

  return (
    <group
      ref={rootRef}
      position={[worldX, groundY, worldZ]}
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
        if (onSelectPasargadae) {
          onSelectPasargadae();
        } else if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
        }
      }}
    >
      {/* سکوی سنگی پایه منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.basePlinthGeo}
        material={sharedResources.stoneDarkPlinthMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.6, foundationSample.foundationHeight), 1]}
        receiveShadow
        castShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* خاک بستر و کف سنگفرش باغ */}
        <mesh
          geometry={sharedResources.gardenEarthGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.18, 0]}
          receiveShadow
        />

      {/* آرامگاه سنگی پاسارگاد در ضلع شمالی باغ */}
      <group position={[0, 0.48, -3.8]}>
        {/* ۶ پله سنگی با ابعاد متناقص */}
        <mesh
          geometry={sharedResources.step1Geo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.11, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.step2Geo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.33, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.step3Geo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.55, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.step4Geo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.77, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.step5Geo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.99, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.step6Geo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 1.21, 0]}
          castShadow
          receiveShadow
        />

        {/* اتاقک سنگی آرامگاه */}
        <mesh
          geometry={sharedResources.chamberGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 1.87, 0]}
          castShadow
          receiveShadow
        />
        {/* درگاه تاریک آرامگاه */}
        <mesh
          geometry={sharedResources.tombDoorGeo}
          material={sharedResources.chamberInteriorMat}
          position={[0, 1.62, 0.51]}
        />

        {/* سقف سنگی شیروانی دو شیب */}
        <mesh
          geometry={sharedResources.tombRoofGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 2.65, 0]}
          rotation={[0, 0, Math.PI / 6]}
          castShadow
        />
      </group>

      {/* حوضچه مرکزی هشت‌ضلعی فیروزه‌ای */}
      <group position={[0, 0.52, 0]}>
        <mesh
          geometry={sharedResources.basinStoneGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.16, 0]}
          receiveShadow
        />
        <mesh
          ref={centralWaterRef}
          geometry={sharedResources.basinWaterGeo}
          material={sharedResources.turquoiseWaterMat}
          position={[0, 0.32, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>

      {/* ۴ جوی آب متقاطع چهارباغ ایرانی */}
      {/* جوی شمالی */}
      <group position={[0, 0.52, -1.9]}>
        <mesh
          geometry={sharedResources.canalStoneGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.08, 0]}
          receiveShadow
        />
        <mesh
          geometry={sharedResources.canalWaterGeo}
          material={sharedResources.turquoiseWaterMat}
          position={[0, 0.2, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
      {/* جوی جنوبی */}
      <group position={[0, 0.52, 2.7]}>
        <mesh
          geometry={sharedResources.canalStoneGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.08, 0]}
          receiveShadow
        />
        <mesh
          geometry={sharedResources.canalWaterGeo}
          material={sharedResources.turquoiseWaterMat}
          position={[0, 0.2, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
      {/* جوی شرقی */}
      <group position={[2.7, 0.52, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh
          geometry={sharedResources.canalStoneGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.08, 0]}
          receiveShadow
        />
        <mesh
          geometry={sharedResources.canalWaterGeo}
          material={sharedResources.turquoiseWaterMat}
          position={[0, 0.2, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
      {/* جوی غربی */}
      <group position={[-2.7, 0.52, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh
          geometry={sharedResources.canalStoneGeo}
          material={sharedResources.stoneLimestoneMat}
          position={[0, 0.08, 0]}
          receiveShadow
        />
        <mesh
          geometry={sharedResources.canalWaterGeo}
          material={sharedResources.turquoiseWaterMat}
          position={[0, 0.2, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>

      {/* ۴ باغچه سبز پیرامونی (چهارگوشه باغ) */}
      <mesh
        geometry={sharedResources.quadrantPlotGeo}
        material={sharedResources.gardenTurfMat}
        position={[2.8, 0.54, 2.8]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.quadrantPlotGeo}
        material={sharedResources.gardenTurfMat}
        position={[-2.8, 0.54, 2.8]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.quadrantPlotGeo}
        material={sharedResources.gardenTurfMat}
        position={[2.8, 0.54, -2.8]}
        receiveShadow
      />
      <mesh
        geometry={sharedResources.quadrantPlotGeo}
        material={sharedResources.gardenTurfMat}
        position={[-2.8, 0.54, -2.8]}
        receiveShadow
      />

      {/* ۱۶ درخت سرو بلندقامت استایلیزه با InstancedMesh */}
      <instancedMesh
        ref={cypressTrunksMeshRef}
        args={[sharedResources.cypressTrunkGeo, sharedResources.cypressTrunkMat, CYPRESS_OFFSETS.length]}
        castShadow
      />
      <instancedMesh
        ref={cypressMeshRef}
        args={[sharedResources.cypressConeGeo, sharedResources.cypressFoliageMat, CYPRESS_OFFSETS.length]}
        castShadow
        receiveShadow
      />

      {/* ذرات نور و شکوفه آرامش پیرامون حوضچه و چهارباغ با InstancedMesh */}
      <instancedMesh
        ref={particlesMeshRef}
        args={[sharedResources.particleGeo, sharedResources.particleMat, particleCount]}
      />
      </group>

      {/* برچسب سه‌بعدی و تعاملی WorldHtml */}
      <WorldHtml
        position={[0, foundationSample.floorLocalY + 4.8, 0]}
        center
        distanceFactor={28}
        zIndexRange={[100, 0]}
      >
        <div
          dir="rtl"
          className={`px-3 py-2 rounded-xl border backdrop-blur-md transition-all duration-200 select-none cursor-pointer text-right pointer-events-auto ${
            hovered
              ? 'bg-slate-950/95 border-amber-400/90 shadow-lg shadow-amber-500/20 scale-105'
              : 'bg-slate-950/80 border-amber-500/50 shadow-md'
          }`}
          style={{ minWidth: '185px' }}
        >
          <div className="flex items-center justify-between gap-1.5 border-b border-amber-500/30 pb-1 mb-1">
            <span className="text-xs font-bold text-amber-200 truncate">پاسارگاد و باغ ایرانی</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-medium">
              {preset.titleFa}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">رضایت:</span>
              <span className="font-bold text-emerald-300 tabular-nums">
                +{snapshot.moraleBonus.toLocaleString('fa-IR')}٪
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">رشد نسل:</span>
              <span className="font-bold text-cyan-300 tabular-nums">
                +{snapshot.generationGrowthBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>
            <div className="flex items-center justify-between col-span-2">
              <span className="text-slate-400">سرزندگی باغ:</span>
              <span
                className={`font-bold tabular-nums ${
                  snapshot.isVitalityLow ? 'text-amber-400' : 'text-teal-300'
                }`}
              >
                {snapshot.gardenVitalityPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>
          </div>

          {/* نشانگر هم‌افزایی ویژه */}
          {snapshot.hasParadiseTriadSynergy ? (
            <div className="mt-1.5 px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/40 text-[10px] text-amber-200 font-medium text-center">
              👑 هم‌افزایی سه‌گانه بهشت‌آباد (مصونیت افت)
            </div>
          ) : snapshot.hasQanatGardenSynergy ? (
            <div className="mt-1.5 px-1.5 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/40 text-[10px] text-cyan-200 font-medium text-center">
              ✨ جریان کاریز در چهارباغ (+۵ رضایت)
            </div>
          ) : null}
        </div>
      </WorldHtml>
    </group>
  );
};
