/**
 * @file QanatSystem3D.tsx
 * @description 3D Ancient Qanat and Kariz Hydraulic Monument (Roadmap 3, Phase 8 — [جشنواره]).
 * Features a line of 5 stone well shaft openings with glowing turquoise halos,
 * instanced vapor/groundwater sparkles, terminal Mazhar pond with living water,
 * greening oasis footprint expanding with extraction mode, and stylized oasis trees.
 * Zero-allocation useFrame loop, full GPU dispose(), and prefersReducedMotion support.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { QanatHydrologySnapshot } from '../utils/iranShahrQanatEngine';

export interface QanatSystem3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: QanatHydrologySnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectQanat?: () => void;
}

const _qanatInstObj = new THREE.Object3D();

// ردیف ۵ دهانه چاه میله قنات در امتداد سفره آب زیرزمینی
const WELL_POSITIONS_X = [-4.2, -2.6, -1.0, 0.6, 2.2] as const;
const MAZHAR_POS_X = 4.3;
const MAZHAR_POS_Z = 0.0;

const OASIS_PALM_OFFSETS = [
  { x: 1.85, z: 1.25, rotY: 0.4, scale: 1.05 },
  { x: 1.45, z: -1.75, rotY: -0.7, scale: 0.92 },
  { x: -1.35, z: 1.85, rotY: 1.2, scale: 0.88 },
] as const;

export const QanatSystem3D: React.FC<QanatSystem3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectQanat,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const vaporMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const mazharWaterRef = useRef<THREE.Mesh | null>(null);
  const oasisGreeningRef = useRef<THREE.Mesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 15 : 25;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 46, groundY, 9.0, 0.82),
    [getGroundY, worldX, worldZ, groundY],
  );

  // پیش‌تخصیص هندسه‌ها و متریال‌های اشتراکی با آزادسازی قطعی در unmount
  const sharedResources = useMemo(() => {
    const vaporGeo = new THREE.BoxGeometry(0.14, 0.28, 0.14);
    const vaporMat = new THREE.MeshStandardMaterial({
      color: '#a5f3fc',
      emissive: '#06b6d4',
      emissiveIntensity: 0.75,
      roughness: 0.2,
      transparent: true,
      opacity: 0.78,
    });

    const stoneWallGeo = new THREE.BoxGeometry(1, 1, 1);
    const wellCurbGeo = new THREE.CylinderGeometry(0.58, 0.72, 0.42, 8);
    const wellHoleGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.44, 8);
    const haloRingGeo = new THREE.RingGeometry(0.24, 0.46, 16);
    const pondBasinGeo = new THREE.CylinderGeometry(1.85, 2.15, 0.48, 10);
    const waterDiscGeo = new THREE.CircleGeometry(1.65, 16);
    const oasisGreeningGeo = new THREE.CircleGeometry(3.6, 20);
    const palmTrunkGeo = new THREE.CylinderGeometry(0.1, 0.16, 1.4, 6);
    const palmFrondGeo = new THREE.ConeGeometry(0.75, 0.55, 5);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#c4a482',
      roughness: 0.92,
      metalness: 0.05,
    });
    const darkEarthMat = new THREE.MeshStandardMaterial({
      color: '#5c4033',
      roughness: 0.95,
      metalness: 0.04,
    });
    const innerPitMat = new THREE.MeshBasicMaterial({
      color: '#082f49',
    });
    const turquoiseHaloMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const pondWaterMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.94,
    });
    const oasisGreeningMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#047857',
      emissiveIntensity: 0.28,
      roughness: 0.85,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    const palmTrunkMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.88,
    });
    const palmLeavesMat = new THREE.MeshStandardMaterial({
      color: '#15803d',
      emissive: '#16a34a',
      emissiveIntensity: 0.18,
      roughness: 0.72,
    });

    return {
      vaporGeo,
      vaporMat,
      stoneWallGeo,
      wellCurbGeo,
      wellHoleGeo,
      haloRingGeo,
      pondBasinGeo,
      waterDiscGeo,
      oasisGreeningGeo,
      palmTrunkGeo,
      palmFrondGeo,
      stoneMat,
      darkEarthMat,
      innerPitMat,
      turquoiseHaloMat,
      pondWaterMat,
      oasisGreeningMat,
      palmTrunkMat,
      palmLeavesMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      sharedResources.vaporGeo.dispose();
      sharedResources.vaporMat.dispose();
      sharedResources.stoneWallGeo.dispose();
      sharedResources.wellCurbGeo.dispose();
      sharedResources.wellHoleGeo.dispose();
      sharedResources.haloRingGeo.dispose();
      sharedResources.pondBasinGeo.dispose();
      sharedResources.waterDiscGeo.dispose();
      sharedResources.oasisGreeningGeo.dispose();
      sharedResources.palmTrunkGeo.dispose();
      sharedResources.palmFrondGeo.dispose();
      sharedResources.stoneMat.dispose();
      sharedResources.darkEarthMat.dispose();
      sharedResources.innerPitMat.dispose();
      sharedResources.turquoiseHaloMat.dispose();
      sharedResources.pondWaterMat.dispose();
      sharedResources.oasisGreeningMat.dispose();
      sharedResources.palmTrunkMat.dispose();
      sharedResources.palmLeavesMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  useEffect(() => {
    sharedResources.vaporMat.emissiveIntensity = 0.7 + nightIntensity * 0.6;
    sharedResources.pondWaterMat.emissiveIntensity = 0.38 + nightIntensity * 0.5;
    sharedResources.turquoiseHaloMat.opacity = 0.65 + nightIntensity * 0.22;
  }, [nightIntensity, sharedResources]);

  // دانه‌های قطعی برای ذرات بخار کاریز
  const particleSeeds = useMemo(() => {
    return Array.from({ length: particleCount }, (_, i) => {
      const wellIndex = i % WELL_POSITIONS_X.length;
      const wellBaseX = WELL_POSITIONS_X[wellIndex];
      const jitterX = (((i * 17) % 9) - 4) * 0.045;
      const jitterZ = (((i * 23) % 9) - 4) * 0.045;
      const speed = 0.75 + ((i * 5) % 4) * 0.16;
      const phase = (i / particleCount) * 1.0;
      const scale = 0.8 + ((i * 11) % 3) * 0.2;
      return { wellBaseX, jitterX, jitterZ, speed, phase, scale };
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
    const dt = Math.min(delta, 0.05);

    // به‌روزرسانی نوسان آب مظهر و انیمیشن ذرات بخار زیرزمینی (Zero-Allocation)
    if (!prefersReducedMotion) {
      if (mazharWaterRef.current) {
        const pulse = 1 + Math.sin(t * 2.4) * 0.035;
        mazharWaterRef.current.scale.set(pulse, pulse, 1);
      }
    }

    const vaporMesh = vaporMeshRef.current;
    if (vaporMesh) {
      const efficiency = Math.max(0.5, snapshot.efficiencyFactor || 1);
      for (let i = 0; i < particleSeeds.length; i += 1) {
        const seed = particleSeeds[i];
        const cycle = prefersReducedMotion
          ? seed.phase
          : (t * seed.speed * efficiency + seed.phase) % 1;
        const y = 0.25 + cycle * 1.6;
        const px = seed.wellBaseX + seed.jitterX + (prefersReducedMotion ? 0 : Math.sin(t * 1.8 + i) * 0.06);
        const pz = seed.jitterZ + (prefersReducedMotion ? 0 : Math.cos(t * 1.8 + i) * 0.06);
        const s = (1 - cycle * 0.5) * seed.scale;

        _qanatInstObj.position.set(px, y, pz);
        _qanatInstObj.rotation.set(0, cycle * Math.PI, 0);
        _qanatInstObj.scale.set(s, s * 1.4, s);
        _qanatInstObj.updateMatrix();
        vaporMesh.setMatrixAt(i, _qanatInstObj.matrix);
      }
      vaporMesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (!snapshot.isConstructed) {
    return null;
  }

  // مقیاس بصری لکه سرسبزی کویر بر اساس شعاع کاریز
  const oasisVisualScale = Math.max(0.75, Math.min(1.55, snapshot.oasisRadius / 160));

  return (
    <group
      ref={rootRef}
      position={[worldX, groundY, worldZ]}
      scale={9.0}
      onClick={(e) => {
        e.stopPropagation();
        onSelectQanat?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      }}
    >
      {/* برچسب تعاملی هیدرولوژی کاریز */}
      <WorldHtml
        position={[0, 4.8, 0]}
        center
        distanceFactor={275}
        zIndexRange={[14, 0]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            onSelectQanat?.();
          }}
          className={`min-w-[44px] min-h-[44px] cursor-pointer select-none whitespace-nowrap rounded-xl border px-3 py-1.5 text-center shadow-xl transition-transform ${
            hovered ? 'scale-105' : ''
          } ${
            snapshot.isAquiferLow
              ? 'bg-amber-950/95 border-amber-400/90 text-amber-100'
              : 'bg-[#042426]/95 border-cyan-400/85 text-cyan-100'
          }`}
        >
          <div className="text-[11px] font-black">
            💧 قنات و کاریز باستانی
          </div>
          <div className="text-[9.5px] font-bold text-cyan-200 mt-0.5 tabular-nums">
            +{snapshot.buildablePlotsBonus.toLocaleString('fa-IR')} زمین در کویر · {snapshot.waterConsumptionReductionPercent.toLocaleString('fa-IR')}٪ صرفه‌جویی آب
            {snapshot.hasWaterNetworkSynergy ? ' · ✨ هم‌افزایی شوشتر' : ''}
            {snapshot.isAquiferLow ? ` · ⚠️ افت آبخوان (${snapshot.aquiferLevelPercent.toLocaleString('fa-IR')}٪)` : ''}
          </div>
        </button>
      </WorldHtml>

      {/* سکوی خاکی و تثبیت‌شده پایه قنات منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.stoneWallGeo}
        material={sharedResources.darkEarthMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[10.5, Math.max(0.5, foundationSample.foundationHeight), 6.4]}
        receiveShadow
        castShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* ۵ دهانه چاه میله قنات با تاج سنگی و هاله نورانی فیروزه‌ای */}
        {WELL_POSITIONS_X.map((wx, idx) => (
          <group key={`qanat_well_${idx}`} position={[wx, 0, 0]}>
            {/* طوقه سنگی دهانه چاه */}
            <mesh
              geometry={sharedResources.wellCurbGeo}
              material={sharedResources.stoneMat}
              position={[0, 0.21, 0]}
              castShadow
              receiveShadow
            />
            {/* گودال تاریک درونی چاه کاریز */}
            <mesh
              geometry={sharedResources.wellHoleGeo}
              material={sharedResources.innerPitMat}
              position={[0, 0.18, 0]}
            />
            {/* هاله درخشان فیروزه‌ای آب‌های زیرزمینی در دهانه */}
            <mesh
              geometry={sharedResources.haloRingGeo}
              material={sharedResources.turquoiseHaloMat}
              position={[0, 0.43, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
          </group>
        ))}

        {/* ذرات درخشان بخار و آب زیرزمینی با InstancedMesh */}
        <instancedMesh
          ref={vaporMeshRef}
          args={[sharedResources.vaporGeo, sharedResources.vaporMat, particleCount]}
          frustumCulled={false}
        />

        {/* لکه سرسبز شدن خاک کویر با شعاع پویا (پالت سبز-فیروزه‌ای) */}
        <mesh
          ref={oasisGreeningRef}
          geometry={sharedResources.oasisGreeningGeo}
          material={sharedResources.oasisGreeningMat}
          position={[MAZHAR_POS_X, 0.03, MAZHAR_POS_Z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[oasisVisualScale, oasisVisualScale, 1]}
          receiveShadow
        />

        {/* حوضچه مظهر قنات (خروج آب زنده از زیر کویر) */}
        <group position={[MAZHAR_POS_X, 0, MAZHAR_POS_Z]}>
          {/* آبگیر سنگی مظهر */}
          <mesh
            geometry={sharedResources.pondBasinGeo}
            material={sharedResources.stoneMat}
            position={[0, 0.24, 0]}
            castShadow
            receiveShadow
          />
          {/* سطح فیروزه‌ای آب زنده مظهر */}
          <mesh
            ref={mazharWaterRef}
            geometry={sharedResources.waterDiscGeo}
            material={sharedResources.pondWaterMat}
            position={[0, 0.45, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />

          {/* درختان نخل/سرو استایلیزه پیرامون واحه و مظهر قنات */}
          {OASIS_PALM_OFFSETS.map((palm, pIdx) => (
            <group
              key={`oasis_palm_${pIdx}`}
              position={[palm.x, 0, palm.z]}
              rotation={[0, palm.rotY, 0]}
              scale={palm.scale}
            >
              {/* تنه درخت */}
              <mesh
                geometry={sharedResources.palmTrunkGeo}
                material={sharedResources.palmTrunkMat}
                position={[0, 0.7, 0]}
                castShadow
              />
              {/* شاخ و برگ نخل */}
              <mesh
                geometry={sharedResources.palmFrondGeo}
                material={sharedResources.palmLeavesMat}
                position={[0, 1.55, 0]}
                castShadow
              />
              <mesh
                geometry={sharedResources.palmFrondGeo}
                material={sharedResources.palmLeavesMat}
                position={[0, 1.85, 0]}
                scale={[0.78, 0.78, 0.78]}
                castShadow
              />
            </group>
          ))}
        </group>
      </group>
    </group>
  );
};
