/**
 * @file YazdWindcatchers3D.tsx
 * @description 3D Yazd Windcatchers Monument (بادگیرهای یزد)
 * (Iran-Shahr Planet, Roadmap 3, Phase 10 — [جشنواره]).
 * Authentic Persian desert vernacular architecture featuring:
 * - Adobe foundation platform adapted to terrain slope via sampleSlopedFoundation
 * - Central-courtyard desert mansion with mud-brick dome and parapets
 * - 3 tall rectangular windcatcher towers of distinct heights with dark vertical ventilation slots
 *   and protruding horizontal wooden beams (iconic visual signature)
 * - Instanced cool airflow particles gently swirling towards the vents
 * - Interactive Persian WorldHtml label with heatwave immunity, resource savings, and dust warning
 * - Complete Zero-Allocation in useFrame, prefersReducedMotion support, and deterministic GPU disposal.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { WindcatchersSnapshot } from '../utils/iranShahrWindcatchersEngine';

export interface YazdWindcatchers3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: WindcatchersSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectWindcatchers?: () => void;
}

const _windInstObj = new THREE.Object3D();

// مشخصات ۳ برج بادگیر مستطیلی یزد در ارتفاع‌ها و ابعاد متمایز
const WINDCATCHER_TOWERS = [
  { id: 'tower_center_tall', x: 0.1, z: -0.3, width: 1.1, depth: 0.95, height: 4.8, ventHeight: 1.4 },
  { id: 'tower_east_mid', x: 1.9, z: 0.5, width: 0.95, depth: 0.85, height: 4.1, ventHeight: 1.2 },
  { id: 'tower_west_flank', x: -1.8, z: 0.4, width: 0.9, depth: 0.8, height: 3.6, ventHeight: 1.1 },
] as const;

// موقعیت تیرک‌های چوبی افقی بیرون‌زده از بدنه برج‌ها (چوب‌های مهار و بالاربند)
const WOODEN_BEAM_OFFSETS = [
  { towerIdx: 0, relY: 2.4, axis: 'x', len: 1.5 },
  { towerIdx: 0, relY: 3.3, axis: 'z', len: 1.35 },
  { towerIdx: 0, relY: 4.0, axis: 'x', len: 1.5 },
  { towerIdx: 1, relY: 2.1, axis: 'x', len: 1.3 },
  { towerIdx: 1, relY: 2.9, axis: 'z', len: 1.2 },
  { towerIdx: 1, relY: 3.5, axis: 'x', len: 1.3 },
  { towerIdx: 2, relY: 1.9, axis: 'x', len: 1.25 },
  { towerIdx: 2, relY: 2.6, axis: 'z', len: 1.15 },
  { towerIdx: 2, relY: 3.1, axis: 'x', len: 1.25 },
] as const;

export const YazdWindcatchers3D: React.FC<YazdWindcatchers3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectWindcatchers,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const airflowMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 16 : 28;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 48, groundY, 9.0, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // پیش‌تخصیص هندسه‌ها و متریال‌های اشتراکی معماری سنتی کویر با آزادسازی قطعی
  const sharedResources = useMemo(() => {
    // هندسه ذرات جریان هوا (خطوط نسیم کشیده و باریک)
    const airflowGeo = new THREE.BoxGeometry(0.12, 0.42, 0.12);
    const airflowMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      roughness: 0.25,
      transparent: true,
      opacity: 0.82,
    });

    // هندسه‌های کالبدی عمارت و بادگیرها
    const adobeBaseGeo = new THREE.BoxGeometry(1, 1, 1);
    const courtyardWallGeo = new THREE.BoxGeometry(1, 1, 1);
    const mudDomeGeo = new THREE.SphereGeometry(1.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const domeFinialGeo = new THREE.CylinderGeometry(0.06, 0.12, 0.55, 6);
    const towerBodyGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerVentSlotGeo = new THREE.BoxGeometry(0.12, 1, 0.22);
    const towerCorniceGeo = new THREE.BoxGeometry(1.08, 0.16, 1.08);
    const woodenBeamGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6);
    const courtyardFloorGeo = new THREE.PlaneGeometry(3.2, 2.8);
    const littleBasinGeo = new THREE.CylinderGeometry(0.55, 0.65, 0.22, 8);
    const basinWaterGeo = new THREE.CircleGeometry(0.5, 12);

    // متریال‌های خشتی و کاهگلی کویر یزد
    const mudBrickMat = new THREE.MeshStandardMaterial({
      color: '#d4a373', // رنگ کاهگل گرم و روشن
      roughness: 0.94,
      metalness: 0.03,
    });
    const bakedBrickMat = new THREE.MeshStandardMaterial({
      color: '#bc6c25', // رنگ آجر ختایی سنتی
      roughness: 0.88,
      metalness: 0.05,
    });
    const darkVentMat = new THREE.MeshBasicMaterial({
      color: '#1a140f', // شیارهای تاریک جریان هوا درون بدنه بادگیر
    });
    const woodenBeamMat = new THREE.MeshStandardMaterial({
      color: '#5c4033', // چوب کهنسال مهار بادگیر
      roughness: 0.9,
      metalness: 0.02,
    });
    const domeAdobeMat = new THREE.MeshStandardMaterial({
      color: '#ddb892', // گنبد خشتی کاهگلی
      roughness: 0.92,
      metalness: 0.04,
    });
    const basinStoneMat = new THREE.MeshStandardMaterial({
      color: '#a39171',
      roughness: 0.85,
    });
    const basinWaterMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.35,
      roughness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    const foundationPlinthMat = new THREE.MeshStandardMaterial({
      color: '#8b7355',
      roughness: 0.96,
      metalness: 0.02,
    });

    return {
      airflowGeo,
      airflowMat,
      adobeBaseGeo,
      courtyardWallGeo,
      mudDomeGeo,
      domeFinialGeo,
      towerBodyGeo,
      towerVentSlotGeo,
      towerCorniceGeo,
      woodenBeamGeo,
      courtyardFloorGeo,
      littleBasinGeo,
      basinWaterGeo,
      mudBrickMat,
      bakedBrickMat,
      darkVentMat,
      woodenBeamMat,
      domeAdobeMat,
      basinStoneMat,
      basinWaterMat,
      foundationPlinthMat,
    };
  }, []);

  // آزادسازی قطعی در unmount برای جلوگیری از نشت حافظه WebGL
  useEffect(() => {
    return () => {
      sharedResources.airflowGeo.dispose();
      sharedResources.airflowMat.dispose();
      sharedResources.adobeBaseGeo.dispose();
      sharedResources.courtyardWallGeo.dispose();
      sharedResources.mudDomeGeo.dispose();
      sharedResources.domeFinialGeo.dispose();
      sharedResources.towerBodyGeo.dispose();
      sharedResources.towerCorniceGeo.dispose();
      sharedResources.woodenBeamGeo.dispose();
      sharedResources.courtyardFloorGeo.dispose();
      sharedResources.littleBasinGeo.dispose();
      sharedResources.basinWaterGeo.dispose();
      sharedResources.towerVentSlotGeo.dispose();

      sharedResources.mudBrickMat.dispose();
      sharedResources.bakedBrickMat.dispose();
      sharedResources.darkVentMat.dispose();
      sharedResources.woodenBeamMat.dispose();
      sharedResources.domeAdobeMat.dispose();
      sharedResources.basinStoneMat.dispose();
      sharedResources.basinWaterMat.dispose();
      sharedResources.foundationPlinthMat.dispose();

      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // تنظیم شدت درخشش نسیم و حوضچه در شب
  useEffect(() => {
    sharedResources.airflowMat.emissiveIntensity = 0.65 + nightIntensity * 0.55;
    sharedResources.basinWaterMat.emissiveIntensity = 0.35 + nightIntensity * 0.45;
  }, [nightIntensity, sharedResources]);

  // دانه‌های قطعی برای ذرات نسیم خنک ورودی به بادگیرها
  const airflowParticleSeeds = useMemo(() => {
    return Array.from({ length: particleCount }, (_, i) => {
      const tower = WINDCATCHER_TOWERS[i % WINDCATCHER_TOWERS.length];
      const angle = (i * 1.37) % (Math.PI * 2);
      const radius = 1.1 + ((i * 7) % 5) * 0.25;
      const speed = 0.8 + ((i * 3) % 4) * 0.2;
      const phase = i / particleCount;
      const scale = 0.8 + ((i * 5) % 3) * 0.2;
      return { tower, angle, radius, speed, phase, scale };
    });
  }, [particleCount]);

  useFrame((state) => {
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
    const airflowMesh = airflowMeshRef.current;

    // به‌روزرسانی جریان ذرات نسیم به سمت دهانه بادگیرها (Zero-Allocation)
    if (airflowMesh) {
      const eff = Math.max(0.6, snapshot.efficiencyFactor || 1);
      for (let i = 0; i < airflowParticleSeeds.length; i += 1) {
        const seed = airflowParticleSeeds[i];
        const cycle = prefersReducedMotion
          ? seed.phase
          : (t * seed.speed * eff + seed.phase) % 1;

        // ذرات از بالا و پیرامون به سمت دهانه بادگیر در حرکتند
        const r = seed.radius * (1 - cycle * 0.55);
        const curAngle = seed.angle + (prefersReducedMotion ? 0 : t * 0.5);
        const px = seed.tower.x + Math.cos(curAngle) * r;
        const pz = seed.tower.z + Math.sin(curAngle) * r;
        // نزول از بالای برج به ارتفاع دریچه‌ها
        const py = seed.tower.height + 0.6 - cycle * (seed.tower.ventHeight + 0.5);
        const s = seed.scale * (1 - cycle * 0.4);

        _windInstObj.position.set(px, py, pz);
        _windInstObj.rotation.set(0, curAngle, Math.PI * 0.1);
        _windInstObj.scale.set(s, s * 1.5, s);
        _windInstObj.updateMatrix();
        airflowMesh.setMatrixAt(i, _windInstObj.matrix);
      }
      airflowMesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (!snapshot.isConstructed) {
    return null;
  }

  return (
    <group
      ref={rootRef}
      position={[worldX, groundY, worldZ]}
      scale={9.0}
      onClick={(e) => {
        e.stopPropagation();
        onSelectWindcatchers?.();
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
      {/* برچسب تعاملی سه‌بعدی بادگیرهای یزد */}
      <WorldHtml
        position={[0, 5.8, 0]}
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
            onSelectWindcatchers?.();
          }}
          className={`min-w-[44px] min-h-[44px] cursor-pointer select-none whitespace-nowrap rounded-xl border px-3 py-1.5 text-center shadow-xl transition-transform ${
            hovered ? 'scale-105' : ''
          } ${
            snapshot.needsVentCleaning
              ? 'bg-amber-950/95 border-amber-400/90 text-amber-100'
              : 'bg-[#1e1710]/95 border-amber-500/85 text-amber-100'
          }`}
        >
          <div className="text-[11px] font-black flex items-center justify-center gap-1.5">
            <span>🌬️ بادگیرهای یزد</span>
            <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-amber-500/30 text-amber-200 border border-amber-400/40 font-bold">
              🛡️ مصونیت موج گرما
            </span>
          </div>
          <div className="text-[9.5px] font-bold text-amber-200 mt-0.5 tabular-nums">
            -{snapshot.waterReductionPercent.toLocaleString('fa-IR')}٪ مصرف آب · +{snapshot.energySavingsPercent.toLocaleString('fa-IR')}٪ انرژی
            {snapshot.hasEvaporativeCoolingSynergy ? ' · ❄️ هم‌افزایی تبخیری با قنات' : ''}
            {snapshot.needsVentCleaning
              ? ` · ⚠️ غبار دریچه‌ها (${snapshot.dustClogPercent.toLocaleString('fa-IR')}٪)`
              : ''}
          </div>
        </button>
      </WorldHtml>

      {/* سکوی خشتی-سنگی بنیاد منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.adobeBaseGeo}
        material={sharedResources.foundationPlinthMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[9.2, Math.max(0.5, foundationSample.foundationHeight), 7.8]}
        receiveShadow
        castShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* عمارت حیاط‌مرکزی کویری با دیوارهای کاهگلی */}
        <group position={[0, 0, 0]}>
          {/* بدنه اصلی عمارت مسکونی دور حیاط */}
          <mesh
            geometry={sharedResources.adobeBaseGeo}
            material={sharedResources.mudBrickMat}
            position={[0, 0.75, 0]}
            scale={[7.4, 1.5, 6.2]}
            castShadow
            receiveShadow
          />

          {/* کف آجری حیاط مرکزی گودنشین */}
          <mesh
            geometry={sharedResources.courtyardFloorGeo}
            material={sharedResources.bakedBrickMat}
            position={[0, 0.02, 0.2]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          />

          {/* حوض فیروزه‌ای کوچک وسط حیاط برای خنک‌سازی باد */}
          <group position={[0, 0.05, 0.2]}>
            <mesh
              geometry={sharedResources.littleBasinGeo}
              material={sharedResources.basinStoneMat}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={sharedResources.basinWaterGeo}
              material={sharedResources.basinWaterMat}
              position={[0, 0.12, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
          </group>

          {/* گنبد خشتی در ضلع جنوب‌غربی حیاط */}
          <group position={[-2.2, 1.5, -1.6]}>
            <mesh
              geometry={sharedResources.mudDomeGeo}
              material={sharedResources.domeAdobeMat}
              scale={[1.3, 1.15, 1.3]}
              castShadow
              receiveShadow
            />
            {/* میله/هلال نوک گنبد */}
            <mesh
              geometry={sharedResources.domeFinialGeo}
              material={sharedResources.bakedBrickMat}
              position={[0, 1.25, 0]}
              castShadow
            />
          </group>

          {/* گنبد خشتی کوچک‌تر در ضلع شمال‌شرقی */}
          <group position={[2.4, 1.5, -1.7]}>
            <mesh
              geometry={sharedResources.mudDomeGeo}
              material={sharedResources.domeAdobeMat}
              scale={[0.95, 0.85, 0.95]}
              castShadow
              receiveShadow
            />
          </group>
        </group>

        {/* ۳ برج بادگیر مرتفع مستطیلی یزد */}
        {WINDCATCHER_TOWERS.map((tower, idx) => (
          <group key={tower.id} position={[tower.x, 0, tower.z]}>
            {/* بدنه اصلی برج بادگیر */}
            <mesh
              geometry={sharedResources.towerBodyGeo}
              material={sharedResources.mudBrickMat}
              position={[0, tower.height * 0.5, 0]}
              scale={[tower.width, tower.height, tower.depth]}
              castShadow
              receiveShadow
            />

            {/* قرنیز و کنگره آجری تاج بادگیر */}
            <mesh
              geometry={sharedResources.towerCorniceGeo}
              material={sharedResources.bakedBrickMat}
              position={[0, tower.height + 0.08, 0]}
              scale={[tower.width, 1, tower.depth]}
              castShadow
            />

            {/* شیارهای عمودی تاریک ورود هوا (چهار جهت) */}
            {/* جبهه شمالی/جنوبی */}
            <mesh
              geometry={sharedResources.towerVentSlotGeo}
              material={sharedResources.darkVentMat}
              position={[0, tower.height - tower.ventHeight * 0.5, 0]}
              scale={[tower.width * 0.65, tower.ventHeight, tower.depth * 1.05]}
            />
            {/* جبهه شرقی/غربی */}
            <mesh
              geometry={sharedResources.towerVentSlotGeo}
              material={sharedResources.darkVentMat}
              position={[0, tower.height - tower.ventHeight * 0.5, 0]}
              scale={[tower.width * 1.05, tower.ventHeight, tower.depth * 0.65]}
            />
          </group>
        ))}

        {/* تیرک‌های چوبی افقی بیرون‌زده از بدنه برج‌ها (امضای بصری بادگیرهای یزد) */}
        {WOODEN_BEAM_OFFSETS.map((beam, bIdx) => {
          const tower = WINDCATCHER_TOWERS[beam.towerIdx];
          const isX = beam.axis === 'x';
          return (
            <mesh
              key={`wind_beam_${bIdx}`}
              geometry={sharedResources.woodenBeamGeo}
              material={sharedResources.woodenBeamMat}
              position={[tower.x, beam.relY, tower.z]}
              rotation={isX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]}
              scale={[1, beam.len, 1]}
              castShadow
            />
          );
        })}

        {/* ذرات نسیم خنک InstancedMesh */}
        <instancedMesh
          ref={airflowMeshRef}
          args={[sharedResources.airflowGeo, sharedResources.airflowMat, particleCount]}
          frustumCulled={false}
        />
      </group>
    </group>
  );
};
