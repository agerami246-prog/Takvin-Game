/**
 * @file MaraghehObservatory3D.tsx
 * @description 3D Monument for Maragheh Observatory (Roadmap 3, Phase 12 — [جشنواره]).
 * Features:
 * - Stepped stone-brick foundation plinth with sampleSlopedFoundation for terrain conform.
 * - Central Ilkhanid cylindrical brick tower with decorative arched buttresses and turquoise tile frieze.
 * - Majestic brick dome with meridian observatory observation chink.
 * - Two flanking side turrets (Library of 400,000 manuscripts and Zij Hall).
 * - Great golden three-ring Armillary Sphere (اسطرلاب طلایی سه‌حلقه‌ای) with central astronomer's sphere.
 * - Swirling starlight particles around the celestial summit via InstancedMesh.
 * - Interactive WorldHtml Persian badge with tech speed bonus, star era status, calibration alert, and synergy badges.
 * - Complete zero-allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  MARAGHEH_OBSERVATION_PRESETS,
  type MaraghehSnapshot,
} from '../utils/iranShahrMaraghehEngine';

export interface MaraghehObservatory3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: MaraghehSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectMaragheh?: () => void;
}

// Reusable Object3D at module scope for zero-allocation in useFrame
const _maraghehInstObj = new THREE.Object3D();

export const MaraghehObservatory3D: React.FC<MaraghehObservatory3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectMaragheh,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const armillaryRing1Ref = useRef<THREE.Mesh | null>(null);
  const armillaryRing2Ref = useRef<THREE.Mesh | null>(null);
  const armillaryRing3Ref = useRef<THREE.Mesh | null>(null);
  const globeRef = useRef<THREE.Mesh | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 10 : 20;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 56, groundY, 12.0, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Pre-allocate all geometries and materials with deterministic disposal on unmount
  const sharedResources = useMemo(() => {
    // ذرات درخشان مدار کیهانی
    const particleGeo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    const particleMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
    });

    // سکوی پلکانی سنگی-آجری پایه
    const basePlinthTier1Geo = new THREE.CylinderGeometry(6.4, 6.7, 0.45, 16);
    const basePlinthTier2Geo = new THREE.CylinderGeometry(5.4, 5.8, 0.45, 16);

    // برج استوانه‌ای مرکزی آجری ایلخانی
    const towerCylinderGeo = new THREE.CylinderGeometry(3.3, 3.5, 4.6, 16);
    const buttressPillarGeo = new THREE.BoxGeometry(0.38, 3.8, 0.6);

    // قرنیز و کتیبه کاشی فیروزه‌ای
    const turquoiseCorniceGeo = new THREE.CylinderGeometry(3.6, 3.4, 0.4, 16);

    // گنبد آجری رصدخانه و شکاف رصد
    const domeGeo = new THREE.SphereGeometry(3.0, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const slitApertureGeo = new THREE.BoxGeometry(0.42, 2.0, 3.05);
    const spireBaseGeo = new THREE.CylinderGeometry(0.32, 0.52, 0.9, 10);

    // دو برجک جانبی (کتابخانه بزرگ و تالار زیج)
    const turretCylinderGeo = new THREE.CylinderGeometry(1.4, 1.6, 3.2, 12);
    const turretConeGeo = new THREE.ConeGeometry(1.65, 1.5, 12);

    // اسطرلاب طلایی سه‌حلقه‌ای (Armillary Sphere)
    const ring1Geo = new THREE.TorusGeometry(1.35, 0.065, 10, 24);
    const ring2Geo = new THREE.TorusGeometry(1.2, 0.058, 10, 24);
    const ring3Geo = new THREE.TorusGeometry(1.05, 0.052, 10, 24);
    const globeGeo = new THREE.SphereGeometry(0.38, 14, 12);
    const axisRodGeo = new THREE.CylinderGeometry(0.04, 0.04, 3.0, 8);

    // متریال‌ها
    const stonePlinthMat = new THREE.MeshStandardMaterial({
      color: '#78716c',
      roughness: 0.92,
      metalness: 0.05,
    });
    const ilkhanidBrickMat = new THREE.MeshStandardMaterial({
      color: '#c2410c',
      roughness: 0.85,
      metalness: 0.08,
    });
    const buttressMat = new THREE.MeshStandardMaterial({
      color: '#9a3412',
      roughness: 0.88,
      metalness: 0.06,
    });
    const turquoiseTileMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#0f766e',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.25,
    });
    const slitInteriorMat = new THREE.MeshBasicMaterial({
      color: '#09090b',
    });
    const goldAstrolabeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.18,
    });
    const celestialGlobeMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.5,
      metalness: 0.65,
      roughness: 0.22,
    });

    return {
      particleGeo,
      particleMat,
      basePlinthTier1Geo,
      basePlinthTier2Geo,
      towerCylinderGeo,
      buttressPillarGeo,
      turquoiseCorniceGeo,
      domeGeo,
      slitApertureGeo,
      spireBaseGeo,
      turretCylinderGeo,
      turretConeGeo,
      ring1Geo,
      ring2Geo,
      ring3Geo,
      globeGeo,
      axisRodGeo,
      stonePlinthMat,
      ilkhanidBrickMat,
      buttressMat,
      turquoiseTileMat,
      slitInteriorMat,
      goldAstrolabeMat,
      celestialGlobeMat,
    };
  }, []);

  // آزادسازی قطعی ۱۰۰٪ منابع GPU در unmount
  useEffect(() => {
    return () => {
      sharedResources.particleGeo.dispose();
      sharedResources.particleMat.dispose();
      sharedResources.basePlinthTier1Geo.dispose();
      sharedResources.basePlinthTier2Geo.dispose();
      sharedResources.towerCylinderGeo.dispose();
      sharedResources.buttressPillarGeo.dispose();
      sharedResources.turquoiseCorniceGeo.dispose();
      sharedResources.domeGeo.dispose();
      sharedResources.slitApertureGeo.dispose();
      sharedResources.spireBaseGeo.dispose();
      sharedResources.turretCylinderGeo.dispose();
      sharedResources.turretConeGeo.dispose();
      sharedResources.ring1Geo.dispose();
      sharedResources.ring2Geo.dispose();
      sharedResources.ring3Geo.dispose();
      sharedResources.globeGeo.dispose();
      sharedResources.axisRodGeo.dispose();
      sharedResources.stonePlinthMat.dispose();
      sharedResources.ilkhanidBrickMat.dispose();
      sharedResources.buttressMat.dispose();
      sharedResources.turquoiseTileMat.dispose();
      sharedResources.slitInteriorMat.dispose();
      sharedResources.goldAstrolabeMat.dispose();
      sharedResources.celestialGlobeMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // واکنش شدت شبانه بر نور گوی و ذرات کیهانی
  useEffect(() => {
    sharedResources.particleMat.emissiveIntensity = 0.85 + nightIntensity * 0.9;
    sharedResources.goldAstrolabeMat.emissiveIntensity = 0.35 + nightIntensity * 0.65;
    sharedResources.celestialGlobeMat.emissiveIntensity = 0.5 + nightIntensity * 0.75;
    sharedResources.turquoiseTileMat.emissiveIntensity = 0.35 + nightIntensity * 0.45;
  }, [nightIntensity, sharedResources]);

  // چرخش اسطرلاب و ذرات نورانی در useFrame با رعایت Zero-Allocation و prefersReducedMotion
  useFrame(({ clock }) => {
    if (prefersReducedMotion) return;
    const time = clock.getElapsedTime();

    // چرخش ۳ حلقه اسطرلاب طلایی در محورهای متقاطع
    if (armillaryRing1Ref.current) {
      armillaryRing1Ref.current.rotation.x = time * 0.42;
    }
    if (armillaryRing2Ref.current) {
      armillaryRing2Ref.current.rotation.y = time * 0.58;
    }
    if (armillaryRing3Ref.current) {
      armillaryRing3Ref.current.rotation.z = time * 0.35;
      armillaryRing3Ref.current.rotation.x = 0.45;
    }
    if (globeRef.current) {
      globeRef.current.rotation.y = time * 0.75;
    }

    // چرخش ذرات نور ستاره‌ای در مدار بالای گنبد
    const mesh = particlesMeshRef.current;
    if (mesh) {
      const count = particleCount;
      const baseR = 3.2;
      const baseH = 8.4;
      for (let i = 0; i < count; i++) {
        const phi = (i / count) * Math.PI * 2 + time * (0.35 + (i % 3) * 0.08);
        const r = baseR + Math.sin(time * 0.8 + i) * 0.6;
        const px = Math.cos(phi) * r;
        const pz = Math.sin(phi) * r;
        const py = baseH + Math.sin(time * 1.2 + i * 1.5) * 0.85;

        _maraghehInstObj.position.set(px, py, pz);
        _maraghehInstObj.rotation.set(time * 0.5 + i, time * 0.7 + i, 0);
        const s = 0.85 + Math.sin(time * 2.0 + i) * 0.25;
        _maraghehInstObj.scale.set(s, s, s);
        _maraghehInstObj.updateMatrix();

        mesh.setMatrixAt(i, _maraghehInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = MARAGHEH_OBSERVATION_PRESETS[snapshot.observationMode];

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
        if (onSelectMaragheh) {
          onSelectMaragheh();
        } else if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
        }
      }}
    >
      {/* سکوی سنگی-آجری دوپله منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.basePlinthTier1Geo}
        material={sharedResources.stonePlinthMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.6, foundationSample.foundationHeight), 1]}
        castShadow
        receiveShadow
      />
      <group position={[0, foundationSample.floorLocalY, 0]}>
      <mesh
        geometry={sharedResources.basePlinthTier2Geo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.22, 0]}
        castShadow
        receiveShadow
      />

      {/* برج استوانه‌ای مرکزی با آجر ایلخانی */}
      <mesh
        geometry={sharedResources.towerCylinderGeo}
        material={sharedResources.ilkhanidBrickMat}
        position={[0, 3.2, 0]}
        castShadow
        receiveShadow
      />

      {/* طاق‌نماها و ستون‌های پیرامونی برج (۸ طاق‌نما) */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
        const angle = (idx / 8) * Math.PI * 2;
        const rad = 3.42;
        return (
          <mesh
            key={idx}
            geometry={sharedResources.buttressPillarGeo}
            material={sharedResources.buttressMat}
            position={[Math.cos(angle) * rad, 3.0, Math.sin(angle) * rad]}
            rotation={[0, -angle + Math.PI / 2, 0]}
            castShadow
          />
        );
      })}

      {/* کتیبه و قرنیز کاشی فیروزه‌ای */}
      <mesh
        geometry={sharedResources.turquoiseCorniceGeo}
        material={sharedResources.turquoiseTileMat}
        position={[0, 5.5, 0]}
        castShadow
      />

      {/* گنبد آجری باشکوه */}
      <mesh
        geometry={sharedResources.domeGeo}
        material={sharedResources.ilkhanidBrickMat}
        position={[0, 5.7, 0]}
        castShadow
      />

      {/* شکاف رصدخانه در امتداد نصف‌النهار گنبد */}
      <mesh
        geometry={sharedResources.slitApertureGeo}
        material={sharedResources.slitInteriorMat}
        position={[0, 6.7, 0]}
      />

      {/* پایه مناره و اسطرلاب */}
      <mesh
        geometry={sharedResources.spireBaseGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 7.8, 0]}
        castShadow
      />

      {/* دو برجک جانبی (کتابخانه ۴۰۰٬۰۰۰ جلدی و تالار زیج) */}
      {/* برجک چپ */}
      <group position={[-4.8, 0.45, 0]}>
        <mesh
          geometry={sharedResources.turretCylinderGeo}
          material={sharedResources.ilkhanidBrickMat}
          position={[0, 1.6, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.turretConeGeo}
          material={sharedResources.turquoiseTileMat}
          position={[0, 3.9, 0]}
          castShadow
        />
      </group>

      {/* برجک راست */}
      <group position={[4.8, 0.45, 0]}>
        <mesh
          geometry={sharedResources.turretCylinderGeo}
          material={sharedResources.ilkhanidBrickMat}
          position={[0, 1.6, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.turretConeGeo}
          material={sharedResources.turquoiseTileMat}
          position={[0, 3.9, 0]}
          castShadow
        />
      </group>

      {/* اسطرلاب طلایی سه‌حلقه‌ای بزرگ بر فراز گنبد */}
      <group position={[0, 9.2, 0]}>
        {/* میله محور کیهانی */}
        <mesh
          geometry={sharedResources.axisRodGeo}
          material={sharedResources.goldAstrolabeMat}
        />

        {/* حلقه ۱ (نصف‌النهار) */}
        <mesh
          ref={armillaryRing1Ref}
          geometry={sharedResources.ring1Geo}
          material={sharedResources.goldAstrolabeMat}
          castShadow
        />

        {/* حلقه ۲ (استوا) */}
        <mesh
          ref={armillaryRing2Ref}
          geometry={sharedResources.ring2Geo}
          material={sharedResources.goldAstrolabeMat}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        />

        {/* حلقه ۳ (منطقه‌البروج) */}
        <mesh
          ref={armillaryRing3Ref}
          geometry={sharedResources.ring3Geo}
          material={sharedResources.goldAstrolabeMat}
          rotation={[0.45, 0, 0]}
          castShadow
        />

        {/* گوی درخشان ستاره‌شناس در مرکز اسطرلاب */}
        <mesh
          ref={globeRef}
          geometry={sharedResources.globeGeo}
          material={sharedResources.celestialGlobeMat}
        />
      </group>

      {/* ذرات نور ستاره‌ای پیرامون اسطرلاب */}
      <instancedMesh
        ref={particlesMeshRef}
        args={[sharedResources.particleGeo, sharedResources.particleMat, particleCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی در فضای سه‌بعدی */}
      <WorldHtml position={[0, 11.2, 0]} center>
        <div
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            if (onSelectMaragheh) {
              onSelectMaragheh();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
          className={`pointer-events-auto select-none px-3.5 py-2.5 rounded-2xl backdrop-blur-md shadow-2xl transition-all duration-200 cursor-pointer border ${
            hovered
              ? 'bg-amber-950/95 border-amber-400 text-white scale-105 ring-2 ring-amber-400/50'
              : 'bg-slate-950/90 border-amber-500/40 text-slate-100 hover:border-amber-400'
          } min-w-[200px] max-w-[280px]`}
        >
          {/* عنوان بنا */}
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 pb-1.5 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-amber-400 font-bold text-xs truncate">
                🔭 رصدخانه مراغه
              </span>
            </div>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          {/* شاخص شتاب فناوری */}
          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">شتاب درخت فناوری:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.techSpeedBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {/* تخفیف پژوهش خرد */}
          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">تخفیف پژوهش:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              -{snapshot.techCostDiscountPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {/* نشان وضعیت مسیر عصر ستارگان */}
          <div className="mt-1 text-[11px] text-emerald-300 font-medium flex items-center gap-1">
            <span>✨</span>
            <span>مسیر عصر ستارگان گشوده شد</span>
          </div>

          {/* هشدار کالیبراسیون اسطرلاب */}
          {snapshot.needsCalibration && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>نیاز به هم‌ترازی اسطرلاب ({snapshot.astrolabeDriftPercent.toLocaleString('fa-IR')}٪)</span>
            </div>
          )}

          {/* نشان هم‌افزایی پاسارگاد + مراغه */}
          {snapshot.hasGardenObservatorySynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              🔭 تأمل در چهارباغ و افلاک
            </div>
          )}

          {/* نشان هم‌افزایی سه‌گانه */}
          {snapshot.hasStarlightTriadSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] text-cyan-200 font-medium truncate">
              🌌 شکوفایی دانش و آب
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت رصدخانه)
          </div>
        </div>
      </WorldHtml>
      </group>
    </group>
  );
};
