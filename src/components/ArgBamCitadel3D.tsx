/**
 * @file ArgBamCitadel3D.tsx
 * @description 3D Monument for Arg-e Bam Citadel (ارگ بم)
 * (Roadmap 3, Phase 16 — Wave 3: Glory & Defense).
 * Features:
 * - Sloped bedrock and foundation matching terrain via sampleSlopedFoundation.
 * - Crenelated outer mud-brick rampart wall with 4 cylindrical-conical corner watchtowers & arched main entrance gate.
 * - Stepped middle quarter (alleys, bazaar chambers in warm kahgel and ochre tones).
 * - Elevated governor's citadel on hilltop with sloped thick walls, traditional windcatcher & small mud-brick dome.
 * - Watchtower torches + subtle golden-desert dust particles via InstancedMesh (night-reactive & graphicsQuality-scaled).
 * - Interactive Persian WorldHtml badge displaying fortification %, garrison resilience %, caravan gold %, kahgel repair warning, and active synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  ARG_BAM_MODE_PRESETS,
  type ArgBamSnapshot,
} from '../utils/iranShahrArgBamEngine';

export interface ArgBamCitadel3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: ArgBamSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectArgBam?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _bamInstObj = new THREE.Object3D();
const _bamInstColor = new THREE.Color();

// 4 corner watchtowers on outer rampart [x, z, radiusTop, radiusBottom, height]
const WATCHTOWER_COORDS: readonly [number, number, number, number, number][] = [
  [-6.8, -6.8, 0.7, 1.1, 3.2],
  [6.8, -6.8, 0.7, 1.1, 3.2],
  [-6.8, 6.8, 0.7, 1.1, 3.2],
  [6.8, 6.8, 0.7, 1.1, 3.2],
];

export const ArgBamCitadel3D: React.FC<ArgBamCitadel3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectArgBam,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const torchesGroupRef = useRef<THREE.Group | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 12 : 24;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 60, groundY, 9.8, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Pre-allocate all geometries and materials with deterministic disposal on unmount
  const sharedResources = useMemo(() => {
    const bedRockGeo = new THREE.BoxGeometry(16.2, 1.1, 16.2);
    const outerPlinthGeo = new THREE.BoxGeometry(14.8, 0.7, 14.8);
    const rampartWallLongGeo = new THREE.BoxGeometry(14.4, 1.4, 0.55);
    const rampartWallSideGeo = new THREE.BoxGeometry(0.55, 1.4, 13.8);
    const gatePillarGeo = new THREE.BoxGeometry(0.52, 2.1, 0.95);
    const gateLintelGeo = new THREE.BoxGeometry(2.4, 0.48, 0.95);

    // Watchtowers: Cylinder
    const watchtowerGeo = new THREE.CylinderGeometry(0.7, 1.1, 3.2, 8);
    const watchtowerCapGeo = new THREE.ConeGeometry(0.85, 0.8, 8);

    // Middle stepped quarter tiers & bazaar chambers
    const midTierGeo = new THREE.BoxGeometry(10.2, 1.8, 10.2);
    const upperHillGeo = new THREE.BoxGeometry(6.6, 2.1, 6.6);

    // Governor's Citadel (ارگ حاکم‌نشین)
    const citadelBodyGeo = new THREE.BoxGeometry(4.2, 2.4, 4.2);
    const citadelRoofGeo = new THREE.ConeGeometry(2.4, 1.3, 4);
    const windcatcherGeo = new THREE.BoxGeometry(0.55, 1.4, 0.55);

    // Torch stands & flame cores
    const torchStandGeo = new THREE.CylinderGeometry(0.22, 0.35, 0.65, 6);
    const flameCoreGeo = new THREE.ConeGeometry(0.22, 0.68, 6);

    // Golden-desert dust particles
    const dustParticleGeo = new THREE.OctahedronGeometry(0.14, 0);

    // Materials: warm kahgel, ochre mud-brick, weathered adobe, torch flame
    const bedRockMat = new THREE.MeshStandardMaterial({
      color: '#82654a',
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const kahgelPlasterMat = new THREE.MeshStandardMaterial({
      color: '#c29b6d',
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    const warmMudBrickMat = new THREE.MeshStandardMaterial({
      color: '#b08053',
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    });
    const ochreCitadelMat = new THREE.MeshStandardMaterial({
      color: '#d49858',
      roughness: 0.85,
      metalness: 0.07,
      flatShading: true,
    });
    const woodTimberMat = new THREE.MeshStandardMaterial({
      color: '#5c3a21',
      roughness: 0.75,
      metalness: 0.1,
    });
    const torchFlameMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f97316',
      emissiveIntensity: 1.4,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const dustParticleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fbbf24',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });

    return {
      bedRockGeo,
      outerPlinthGeo,
      rampartWallLongGeo,
      rampartWallSideGeo,
      gatePillarGeo,
      gateLintelGeo,
      watchtowerGeo,
      watchtowerCapGeo,
      midTierGeo,
      upperHillGeo,
      citadelBodyGeo,
      citadelRoofGeo,
      windcatcherGeo,
      torchStandGeo,
      flameCoreGeo,
      dustParticleGeo,
      bedRockMat,
      kahgelPlasterMat,
      warmMudBrickMat,
      ochreCitadelMat,
      woodTimberMat,
      torchFlameMat,
      dustParticleMat,
    };
  }, []);

  // آزادسازی قطعی تمام هندسه‌ها و متریال‌ها هنگام unmount
  useEffect(() => {
    return () => {
      sharedResources.bedRockGeo.dispose();
      sharedResources.outerPlinthGeo.dispose();
      sharedResources.rampartWallLongGeo.dispose();
      sharedResources.rampartWallSideGeo.dispose();
      sharedResources.gatePillarGeo.dispose();
      sharedResources.gateLintelGeo.dispose();
      sharedResources.watchtowerGeo.dispose();
      sharedResources.watchtowerCapGeo.dispose();
      sharedResources.midTierGeo.dispose();
      sharedResources.upperHillGeo.dispose();
      sharedResources.citadelBodyGeo.dispose();
      sharedResources.citadelRoofGeo.dispose();
      sharedResources.windcatcherGeo.dispose();
      sharedResources.torchStandGeo.dispose();
      sharedResources.flameCoreGeo.dispose();
      sharedResources.dustParticleGeo.dispose();
      sharedResources.bedRockMat.dispose();
      sharedResources.kahgelPlasterMat.dispose();
      sharedResources.warmMudBrickMat.dispose();
      sharedResources.ochreCitadelMat.dispose();
      sharedResources.woodTimberMat.dispose();
      sharedResources.torchFlameMat.dispose();
      sharedResources.dustParticleMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // رنگ‌بندی ذرات گرد طلایی-کویر در InstancedMesh
  useEffect(() => {
    const particlesMesh = particlesMeshRef.current;
    if (!particlesMesh) return;
    for (let i = 0; i < particleCount; i += 1) {
      _bamInstColor.set(i % 2 === 0 ? '#fbbf24' : '#f59e0b');
      particlesMesh.setColorAt(i, _bamInstColor);
      if (prefersReducedMotion) {
        const angle = (i / particleCount) * Math.PI * 2;
        const r = 5.8 + (i % 3) * 0.7;
        _bamInstObj.position.set(
          Math.cos(angle) * r,
          3.2 + (i % 4) * 0.9,
          Math.sin(angle) * r,
        );
        _bamInstObj.rotation.set(0.2, angle, 0);
        _bamInstObj.scale.set(1, 1, 1);
        _bamInstObj.updateMatrix();
        particlesMesh.setMatrixAt(i, _bamInstObj.matrix);
      }
    }
    if (particlesMesh.instanceColor) {
      particlesMesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      particlesMesh.instanceMatrix.needsUpdate = true;
    }
  }, [particleCount, prefersReducedMotion]);

  // واکنش به تاریکی شب برای درخشش مشعل‌ها
  useEffect(() => {
    sharedResources.torchFlameMat.emissiveIntensity = 1.4 + nightIntensity * 1.6;
    sharedResources.dustParticleMat.emissiveIntensity = 0.9 + nightIntensity * 1.3;
  }, [nightIntensity, sharedResources]);

  // حلقه انیمیشن Zero-Allocation برای مشعل‌ها و ذرات گرد و غبار کویری
  useFrame(({ clock }) => {
    if (prefersReducedMotion) return;
    const time = clock.getElapsedTime();

    const torchesGroup = torchesGroupRef.current;
    if (torchesGroup) {
      const children = torchesGroup.children;
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        const flicker = 0.9 + Math.sin(time * 7.2 + i * 2.1) * 0.18;
        child.scale.set(1, flicker, 1);
      }
    }

    const particlesMesh = particlesMeshRef.current;
    if (particlesMesh) {
      for (let i = 0; i < particleCount; i += 1) {
        const angle = (i / particleCount) * Math.PI * 2 + time * 0.35;
        const radius = 5.5 + Math.sin(time * 0.8 + i) * 0.5;
        const px = Math.cos(angle) * radius;
        const pz = Math.sin(angle) * radius;
        const py = 2.8 + (i % 4) * 1.2 + Math.sin(time * 1.2 + i * 0.7) * 0.45;
        const s = 0.75 + Math.sin(time * 2.1 + i) * 0.3;

        _bamInstObj.position.set(px, py, pz);
        _bamInstObj.rotation.set(time * 0.6 + i, time * 0.4 + i, 0);
        _bamInstObj.scale.set(s, s, s);
        _bamInstObj.updateMatrix();
        particlesMesh.setMatrixAt(i, _bamInstObj.matrix);
      }
      particlesMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = ARG_BAM_MODE_PRESETS[snapshot.citadelMode];

  const handleOpenDetails = () => {
    if (onSelectArgBam) {
      onSelectArgBam();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
    }
  };

  return (
    <group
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
        handleOpenDetails();
      }}
    >
      {/* صخره زیرین و پی شیب‌دار منطبق با زمین */}
      <mesh
        geometry={sharedResources.bedRockGeo}
        material={sharedResources.bedRockMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.75, foundationSample.foundationHeight), 1]}
        castShadow
        receiveShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* سکوی خشتی پایه ارگ */}
        <mesh
          geometry={sharedResources.outerPlinthGeo}
          material={sharedResources.kahgelPlasterMat}
          position={[0, 0.35, 0]}
          castShadow
          receiveShadow
        />

        {/* حصار بیرونی کنگره‌دار ارگ بم */}
        <mesh
          geometry={sharedResources.rampartWallLongGeo}
          material={sharedResources.warmMudBrickMat}
          position={[0, 1.05, -7.15]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.rampartWallSideGeo}
          material={sharedResources.warmMudBrickMat}
          position={[-7.15, 1.05, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.rampartWallSideGeo}
          material={sharedResources.warmMudBrickMat}
          position={[7.15, 1.05, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.rampartWallLongGeo}
          material={sharedResources.warmMudBrickMat}
          position={[0, 1.05, 7.15]}
          castShadow
          receiveShadow
        />

        {/* دروازه طاقی اصلی ورودی در جبهه جنوبی (+Z) */}
        <group position={[0, 0.7, 7.15]}>
          <mesh
            geometry={sharedResources.gatePillarGeo}
            material={sharedResources.warmMudBrickMat}
            position={[-1.15, 1.05, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gatePillarGeo}
            material={sharedResources.warmMudBrickMat}
            position={[1.15, 1.05, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gateLintelGeo}
            material={sharedResources.ochreCitadelMat}
            position={[0, 2.15, 0]}
            castShadow
          />
        </group>

        {/* ۴ برج دیده‌بانی استوانه‌ای-مخروطی در چهار گوشه حصار */}
        {WATCHTOWER_COORDS.map(([wx, wz, , , wh], idx) => (
          <group key={`watchtower_${idx}`} position={[wx, 0.7, wz]}>
            <mesh
              geometry={sharedResources.watchtowerGeo}
              material={sharedResources.warmMudBrickMat}
              position={[0, wh * 0.5, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={sharedResources.watchtowerCapGeo}
              material={sharedResources.ochreCitadelMat}
              position={[0, wh + 0.4, 0]}
              castShadow
            />
          </group>
        ))}

        {/* بخش پلکانی میانی (کوچه‌ها، بازارچه و حجره‌های خشتی) */}
        <mesh
          geometry={sharedResources.midTierGeo}
          material={sharedResources.kahgelPlasterMat}
          position={[0, 1.9, 0]}
          castShadow
          receiveShadow
        />

        {/* پشته صخره‌ای و طبقه بالایی */}
        <mesh
          geometry={sharedResources.upperHillGeo}
          material={sharedResources.warmMudBrickMat}
          position={[0, 3.8, 0]}
          castShadow
          receiveShadow
        />

        {/* ارگ حاکم‌نشین مرتفع (قله صخره با دیوارهای شیب‌دار، بادگیر و گنبد) */}
        <group position={[0, 4.85, 0]}>
          <mesh
            geometry={sharedResources.citadelBodyGeo}
            material={sharedResources.ochreCitadelMat}
            position={[0, 1.2, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.citadelRoofGeo}
            material={sharedResources.warmMudBrickMat}
            position={[0, 3.05, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.windcatcherGeo}
            material={sharedResources.woodTimberMat}
            position={[1.1, 2.7, 1.1]}
            castShadow
          />
        </group>

        {/* مشعل‌های برج‌های دیده‌بانی */}
        <group ref={torchesGroupRef}>
          {WATCHTOWER_COORDS.map(([wx, wz, , , wh], idx) => (
            <group key={`torch_${idx}`} position={[wx, 0.7 + wh + 0.8, wz]}>
              <mesh
                geometry={sharedResources.torchStandGeo}
                material={sharedResources.woodTimberMat}
                position={[0, 0.3, 0]}
                castShadow
              />
              <mesh
                geometry={sharedResources.flameCoreGeo}
                material={sharedResources.torchFlameMat}
                position={[0, 0.75, 0]}
              />
            </group>
          ))}
        </group>

        {/* ذرات گرد و غبار طلایی-کویر با InstancedMesh */}
        <instancedMesh
          ref={particlesMeshRef}
          args={[
            sharedResources.dustParticleGeo,
            sharedResources.dustParticleMat,
            particleCount,
          ]}
          frustumCulled={false}
        />

        {/* برچسب تعاملی فارسی */}
        <WorldHtml position={[0, 9.4, 0]} center>
          <div
            dir="rtl"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenDetails();
            }}
            className={`pointer-events-auto select-none px-3.5 py-2.5 rounded-2xl backdrop-blur-md shadow-2xl transition-all duration-200 cursor-pointer border ${
              hovered
                ? 'bg-amber-950/95 border-amber-400 text-white scale-105 ring-2 ring-amber-400/50'
                : 'bg-slate-950/90 border-amber-500/45 text-slate-100 hover:border-amber-400'
            } min-w-[210px] max-w-[290px]`}
          >
            {/* عنوان بنا */}
            <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 pb-1.5 mb-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-amber-300 font-bold text-xs truncate">
                  🏰 ارگ بم
                </span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-medium shrink-0">
                {activePreset.titleFa}
              </span>
            </div>

            {/* استحکامات دفاعی */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">استحکامات دفاعی:</span>
              <span className="font-bold text-amber-300 tabular-nums">
                +{snapshot.fortificationBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* تاب‌آوری پادگان */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">تاب‌آوری پادگان:</span>
              <span className="font-bold text-cyan-300 tabular-nums">
                +{snapshot.garrisonResiliencePercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* درآمد کاروان‌ها */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">درآمد کاروان‌ها:</span>
              <span className="font-bold text-emerald-300 tabular-nums">
                +{snapshot.caravanGoldBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* هشدار مرمت اندود کاهگل */}
            {snapshot.needsKahgelRepair && (
              <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
                <span>⚠️</span>
                <span>
                  نیاز به مرمت کاهگل (
                  {snapshot.kahgelErosionPercent.toLocaleString('fa-IR')}٪)
                </span>
              </div>
            )}

            {/* نشان هم‌افزایی دژ کویری */}
            {snapshot.hasOasisFortressSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-400/40 text-[10px] text-teal-200 font-medium truncate">
                💧 دژ و کاریز: قنات + ارگ بم
              </div>
            )}

            {/* نشان هم‌افزایی سپر دوگانه */}
            {snapshot.hasTwinFortressSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
                🛡️ سپر دوگانه: چغازنبیل + ارگ بم
              </div>
            )}

            {/* نشان هم‌افزایی دژهای کویر */}
            {snapshot.hasDesertCitadelTriadSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-400/40 text-[10px] text-orange-200 font-medium truncate">
                🏜️ دژهای کویر: بادگیر + یخچال + ارگ بم
              </div>
            )}

            <div className="mt-1 text-[9px] text-slate-400 text-center">
              (کلیک برای مدیریت ارگ و پادگان)
            </div>
          </div>
        </WorldHtml>
      </group>
    </group>
  );
};
