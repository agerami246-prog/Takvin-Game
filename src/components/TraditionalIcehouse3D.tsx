/**
 * @file TraditionalIcehouse3D.tsx
 * @description 3D Ancient Mud-brick Icehouse Monument (یخچال‌های خشتی باستانی)
 * (Iran-Shahr Planet, Roadmap 3, Phase 11 — [جشنواره]).
 * Authentic Persian vernacular desert architecture featuring:
 * - Adobe foundation platform adapted to terrain slope via sampleSlopedFoundation
 * - Stepped conical dome (گنبد مطبق و پلکانی) coated with white-cream sarouj plaster
 * - Tall south shading wall (دیوار سایه‌انداز) with protective end buttresses
 * - Shallow rectangular ice freezing basin (حوضچه یخ‌بندان) in the wall's shadow
 * - Vaulted subterranean cellar entrance (دهانه طاقی سرداب) with heavy wooden door
 * - Instanced cool mist and ice crystal particles drifting above the basin and cellar
 * - Interactive Persian WorldHtml label with winter famine immunity, ice reserve, and plaster status
 * - Complete Zero-Allocation in useFrame, prefersReducedMotion support, and deterministic GPU disposal.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { IcehouseSnapshot } from '../utils/iranShahrIcehouseEngine';

export interface TraditionalIcehouse3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: IcehouseSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectIcehouse?: () => void;
}

const _iceInstObj = new THREE.Object3D();

// حلقه‌های گنبد مخروطی پلکانی یخچال (از پایین‌ترین لایه تا نوک مخروط)
const DOME_TIERS = [
  { level: 0, rTop: 2.35, rBottom: 2.65, height: 0.65, y: 0.32 },
  { level: 1, rTop: 1.95, rBottom: 2.30, height: 0.65, y: 0.97 },
  { level: 2, rTop: 1.55, rBottom: 1.90, height: 0.65, y: 1.62 },
  { level: 3, rTop: 1.15, rBottom: 1.50, height: 0.65, y: 2.27 },
  { level: 4, rTop: 0.75, rBottom: 1.10, height: 0.65, y: 2.92 },
  { level: 5, rTop: 0.25, rBottom: 0.70, height: 0.75, y: 3.62 },
] as const;

export const TraditionalIcehouse3D: React.FC<TraditionalIcehouse3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectIcehouse,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const mistMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 16 : 28;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 48, groundY, 10.0, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // پیش‌تخصیص هندسه‌ها و متریال‌های اشتراکی با آزادسازی قطعی
  const sharedResources = useMemo(() => {
    // هندسه ذرات کریستال یخ و مه سرد (مکعب‌های کوچک نورانی)
    const mistGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mistMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85,
    });

    // لایه‌های گنبد پلکانی مخروطی
    const tierGeos = DOME_TIERS.map(
      (t) => new THREE.CylinderGeometry(t.rTop, t.rBottom, t.height, 16),
    );
    // لبه‌های برآمده ساروجی بین پله‌ها
    const corniceGeos = DOME_TIERS.map(
      (t) => new THREE.CylinderGeometry(t.rBottom + 0.08, t.rBottom + 0.08, 0.1, 16),
    );

    // نوک گنبد و کلاهک مخروط
    const domeFinialGeo = new THREE.CylinderGeometry(0.08, 0.22, 0.6, 8);
    const domeFinialBallGeo = new THREE.SphereGeometry(0.2, 8, 8);

    // دیوار سایه‌انداز خشتی طویل
    const shadeWallMainGeo = new THREE.BoxGeometry(7.6, 2.8, 0.45);
    const shadeWallWingGeo = new THREE.BoxGeometry(1.6, 2.5, 0.45);
    const shadeWallCopingGeo = new THREE.BoxGeometry(7.8, 0.15, 0.55);

    // حوضچه مستطیلی یخ‌بندان و لایه‌های آب/یخ
    const basinBorderGeo = new THREE.BoxGeometry(5.4, 0.35, 1.6);
    const basinIceGeo = new THREE.PlaneGeometry(5.1, 1.3);

    // طاق ورودی سرداب و پله‌ها
    const portalArchGeo = new THREE.BoxGeometry(1.2, 1.5, 0.6);
    const portalDoorGeo = new THREE.PlaneGeometry(0.75, 1.15);
    const stepGeos = [
      new THREE.BoxGeometry(1.1, 0.15, 0.4),
      new THREE.BoxGeometry(1.0, 0.15, 0.35),
      new THREE.BoxGeometry(0.9, 0.15, 0.3),
    ];

    // متریال‌های ساروج، خشت و یخ
    const saroujPlasterMat = new THREE.MeshStandardMaterial({
      color: '#f3ece1', // اندود ساروج سفید-کرمی عایق گرما
      roughness: 0.88,
      metalness: 0.04,
    });
    const adobeWallMat = new THREE.MeshStandardMaterial({
      color: '#d4a373', // خشت و کاهگل گرم دیواره‌ها
      roughness: 0.94,
      metalness: 0.02,
    });
    const bakedBrickTrimMat = new THREE.MeshStandardMaterial({
      color: '#bc6c25', // آجر ختایی طاق و لبه‌ها
      roughness: 0.85,
      metalness: 0.05,
    });
    const basinIceMat = new THREE.MeshStandardMaterial({
      color: '#a5f3fc', // بلورهای یخ فیروزه‌ای-آبی
      emissive: '#0284c7',
      emissiveIntensity: 0.4,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    });
    const woodenDoorMat = new THREE.MeshStandardMaterial({
      color: '#452a16', // چوب تیره سرداب
      roughness: 0.9,
    });
    const foundationPlinthMat = new THREE.MeshStandardMaterial({
      color: '#8b7355',
      roughness: 0.96,
      metalness: 0.02,
    });

    return {
      mistGeo,
      mistMat,
      tierGeos,
      corniceGeos,
      domeFinialGeo,
      domeFinialBallGeo,
      shadeWallMainGeo,
      shadeWallWingGeo,
      shadeWallCopingGeo,
      basinBorderGeo,
      basinIceGeo,
      portalArchGeo,
      portalDoorGeo,
      stepGeos,
      saroujPlasterMat,
      adobeWallMat,
      bakedBrickTrimMat,
      basinIceMat,
      woodenDoorMat,
      foundationPlinthMat,
    };
  }, []);

  // آزادسازی قطعی در unmount برای جلوگیری از نشت حافظه WebGL
  useEffect(() => {
    return () => {
      sharedResources.mistGeo.dispose();
      sharedResources.mistMat.dispose();
      sharedResources.tierGeos.forEach((g) => g.dispose());
      sharedResources.corniceGeos.forEach((g) => g.dispose());
      sharedResources.domeFinialGeo.dispose();
      sharedResources.domeFinialBallGeo.dispose();
      sharedResources.shadeWallMainGeo.dispose();
      sharedResources.shadeWallWingGeo.dispose();
      sharedResources.shadeWallCopingGeo.dispose();
      sharedResources.basinBorderGeo.dispose();
      sharedResources.basinIceGeo.dispose();
      sharedResources.portalArchGeo.dispose();
      sharedResources.portalDoorGeo.dispose();
      sharedResources.stepGeos.forEach((g) => g.dispose());

      sharedResources.saroujPlasterMat.dispose();
      sharedResources.adobeWallMat.dispose();
      sharedResources.bakedBrickTrimMat.dispose();
      sharedResources.basinIceMat.dispose();
      sharedResources.woodenDoorMat.dispose();
      sharedResources.foundationPlinthMat.dispose();

      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // تنظیم شدت درخشش کریستال یخ در شب
  useEffect(() => {
    sharedResources.mistMat.emissiveIntensity = 0.65 + nightIntensity * 0.55;
    sharedResources.basinIceMat.emissiveIntensity = 0.4 + nightIntensity * 0.45;
  }, [nightIntensity, sharedResources]);

  // دانه‌های قطعی برای ذرات مه سرد و بلورهای یخ پیرامون حوضچه و دهانه سرداب
  const mistParticleSeeds = useMemo(() => {
    return Array.from({ length: particleCount }, (_, i) => {
      // نیمی روی حوضچه یخ‌بندان، نیمی پیرامون ورودی سرداب و گنبد
      const isBasin = i % 2 === 0;
      const baseX = isBasin ? ((i * 1.3) % 4.6) - 2.3 : ((i * 0.9) % 2.0) - 1.0;
      const baseZ = isBasin ? -1.3 + ((i * 0.4) % 0.8) - 0.4 : 2.2 + ((i * 0.5) % 0.9);
      const baseY = isBasin ? 0.35 + ((i * 0.2) % 0.6) : 0.4 + ((i * 0.3) % 0.8);
      const speed = 0.7 + ((i * 3) % 4) * 0.25;
      const phase = i / particleCount;
      const scale = 0.75 + ((i * 5) % 4) * 0.15;
      return { baseX, baseZ, baseY, speed, phase, scale };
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
    const mistMesh = mistMeshRef.current;

    // به‌روزرسانی رقص ذرات مه و یخ (Zero-Allocation کامل در useFrame)
    if (mistMesh) {
      const eff = Math.max(0.6, snapshot.efficiencyFactor || 1);
      for (let i = 0; i < mistParticleSeeds.length; i += 1) {
        const seed = mistParticleSeeds[i];
        const cycle = prefersReducedMotion
          ? seed.phase
          : (t * seed.speed * eff + seed.phase) % 1;

        // صعود نرم مه سرد از حوضچه و سپس پخش در نسیم
        const px = seed.baseX + (prefersReducedMotion ? 0 : Math.sin(t * 1.2 + seed.phase * 6) * 0.25);
        const py = seed.baseY + cycle * 0.9;
        const pz = seed.baseZ + (prefersReducedMotion ? 0 : Math.cos(t * 0.9 + seed.phase * 5) * 0.2);
        const s = seed.scale * (1 - cycle * 0.5);

        _iceInstObj.position.set(px, py, pz);
        _iceInstObj.rotation.set(t * 0.4 + i, t * 0.6 + i, 0);
        _iceInstObj.scale.set(s, s, s);
        _iceInstObj.updateMatrix();

        mistMesh.setMatrixAt(i, _iceInstObj.matrix);
      }
      mistMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const handleClick = (e: { stopPropagation?: () => void }) => {
    e.stopPropagation?.();
    if (onSelectIcehouse) {
      onSelectIcehouse();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
    }
  };

  return (
    <group
      ref={rootRef}
      position={[worldX, groundY, worldZ]}
    >
      {/* سکوی خشتی پایه متناسب با شیب زمین */}
      <mesh
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.5, foundationSample.foundationHeight), 1]}
        material={sharedResources.foundationPlinthMat}
        receiveShadow
      >
        <cylinderGeometry args={[5.2, 5.6, 1.0, 18]} />
      </mesh>

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* گنبد مخروطی پلکانی با اندود سفید-کرمی ساروج */}
        <group position={[0, 0, 0]}>
          {DOME_TIERS.map((tier, idx) => (
          <React.Fragment key={`tier_${tier.level}`}>
            {/* لایه مخروطی ساروجی */}
            <mesh
              position={[0, tier.y, 0]}
              geometry={sharedResources.tierGeos[idx]}
              material={sharedResources.saroujPlasterMat}
              castShadow
              receiveShadow
            />
            {/* لبه پله‌ای ساروجی */}
            <mesh
              position={[0, tier.y - tier.height * 0.5 + 0.05, 0]}
              geometry={sharedResources.corniceGeos[idx]}
              material={sharedResources.bakedBrickTrimMat}
              castShadow
            />
          </React.Fragment>
        ))}

        {/* نوک گنبد و گلدسته کلاهک مخروطی */}
        <mesh
          position={[0, 4.3, 0]}
          geometry={sharedResources.domeFinialGeo}
          material={sharedResources.bakedBrickTrimMat}
          castShadow
        />
        <mesh
          position={[0, 4.65, 0]}
          geometry={sharedResources.domeFinialBallGeo}
          material={sharedResources.saroujPlasterMat}
          castShadow
        />
      </group>

      {/* دیوار سایه‌انداز خشتی عظیم در ضلع جنوبی (برای جلوگیری از تابش خورشید به حوضچه) */}
      <group position={[0, 0, -2.1]}>
        {/* دیوار اصلی شرقی-غربی */}
        <mesh
          position={[0, 1.4, 0]}
          geometry={sharedResources.shadeWallMainGeo}
          material={sharedResources.adobeWallMat}
          castShadow
          receiveShadow
        />
        {/* کتیبه و جان‌پناه آجری تاج دیوار */}
        <mesh
          position={[0, 2.85, 0]}
          geometry={sharedResources.shadeWallCopingGeo}
          material={sharedResources.bakedBrickTrimMat}
          castShadow
        />
        {/* باله جناحی غربی (انحنای محافظ) */}
        <mesh
          position={[-3.8, 1.25, 0.65]}
          rotation={[0, 0.45, 0]}
          geometry={sharedResources.shadeWallWingGeo}
          material={sharedResources.adobeWallMat}
          castShadow
        />
        {/* باله جناحی شرقی (انحنای محافظ) */}
        <mesh
          position={[3.8, 1.25, 0.65]}
          rotation={[0, -0.45, 0]}
          geometry={sharedResources.shadeWallWingGeo}
          material={sharedResources.adobeWallMat}
          castShadow
        />
      </group>

      {/* حوضچه مستطیلی کم‌عمق یخ‌بندان در سایه دیوار */}
      <group position={[0, 0, -1.2]}>
        {/* دیواره و کف حوضچه خشتی */}
        <mesh
          position={[0, 0.12, 0]}
          geometry={sharedResources.basinBorderGeo}
          material={sharedResources.adobeWallMat}
          receiveShadow
        />
        {/* سطح بلورهای یخی-فیروزه‌ای براق */}
        <mesh
          position={[0, 0.28, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={sharedResources.basinIceGeo}
          material={sharedResources.basinIceMat}
          receiveShadow
        />
      </group>

      {/* دهانه طاقی ورودی سرداب در ضلع شمالی */}
      <group position={[0, 0, 2.25]}>
        {/* طاق جناغی ورودی */}
        <mesh
          position={[0, 0.75, 0]}
          geometry={sharedResources.portalArchGeo}
          material={sharedResources.bakedBrickTrimMat}
          castShadow
          receiveShadow
        />
        {/* درگاه چوبی کهن سنتی */}
        <mesh
          position={[0, 0.65, 0.28]}
          geometry={sharedResources.portalDoorGeo}
          material={sharedResources.woodenDoorMat}
        />
        {/* پله‌های هبوط به سرداب خنک */}
        {sharedResources.stepGeos.map((stepGeo, i) => (
          <mesh
            key={`step_${i}`}
            position={[0, 0.12 + i * 0.1, 0.65 - i * 0.22]}
            geometry={stepGeo}
            material={sharedResources.bakedBrickTrimMat}
            receiveShadow
          />
        ))}
      </group>

        {/* ذرات مه سرد و بلورهای یخ پیرامون دهانه سرداب و حوضچه */}
        <instancedMesh
          ref={mistMeshRef}
          args={[sharedResources.mistGeo, sharedResources.mistMat, particleCount]}
          frustumCulled={false}
        />
      </group>

      {/* برچسب تعاملی سه‌بعدی به زبان فارسی با اطلاعات زنده */}
      <WorldHtml position={[0, foundationSample.floorLocalY + 5.2, 0]} center>
        <div
          dir="rtl"
          onClick={handleClick}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseEnter={() => {
            setHovered(true);
            if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
          }}
          onMouseLeave={() => {
            setHovered(false);
            if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
          }}
          className={`cursor-pointer select-none rounded-2xl border px-3 py-2 text-center shadow-xl backdrop-blur-md transition-all duration-200 min-w-[170px] ${
            hovered
              ? 'scale-105 border-cyan-400 bg-slate-900/95 shadow-cyan-500/30'
              : 'border-cyan-500/50 bg-slate-950/85 shadow-black/60'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-black text-cyan-200">
            <span>❄️</span>
            <span>یخچال خشتی باستانی</span>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
            <span className="rounded-md border border-cyan-400/40 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
              مصونیت قحطی زمستان
            </span>
            <span className="rounded-md border border-blue-400/40 bg-blue-950/60 px-1.5 py-0.5 text-[10px] font-medium text-blue-200 tabular-nums">
              ذخیره یخ: {snapshot.iceReservePercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {snapshot.needsPlasterMaintenance && (
            <div className="mt-1 rounded-md border border-amber-400/60 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 animate-pulse">
              ⚠️ نیاز به مرمت اندود ساروج
            </div>
          )}

          {snapshot.hasDesertClimateTriadSynergy && (
            <div className="mt-1 rounded-md border border-teal-400/60 bg-teal-950/70 px-1.5 py-0.5 text-[9px] font-bold text-teal-200">
              ✨ مثلث اقلیم کویر (قنات+بادگیر+یخچال)
            </div>
          )}
        </div>
      </WorldHtml>
    </group>
  );
};
