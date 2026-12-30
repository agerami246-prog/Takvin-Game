/**
 * @file ChoghaZanbilZiggurat3D.tsx
 * @description 3D Monument for Chogha Zanbil Ziggurat (زیگورات چغازنبیل)
 * (Roadmap 3, Phase 15 — Wave 3: Glory & Defense).
 * Features:
 * - Sloped mud-brick sacred courtyard platform with low perimeter wall via sampleSlopedFoundation.
 * - Authentic 5-tier stepped Elamite brick pyramid in warm baked ochre brick with turquoise and lapis glazed-brick bands.
 * - Central vaulted entrance stairway ascending tiers to the upper Temple of Inshushinak.
 * - 4 corner guard fire braziers and golden-lapis defensive shield particles via InstancedMesh (night-reactive & graphicsQuality-scaled).
 * - Interactive Persian WorldHtml badge showing city defense %, crisis damage reduction %, brick restoration warning, and active synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  CHOGHA_ZANBIL_MODE_PRESETS,
  type ChoghaZanbilSnapshot,
} from '../utils/iranShahrChoghaZanbilEngine';

export interface ChoghaZanbilZiggurat3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: ChoghaZanbilSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectChoghaZanbil?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _zigguratInstObj = new THREE.Object3D();
const _zigguratInstColor = new THREE.Color();

// 5 stepped Ziggurat tiers [width, height, depth, centerY]
const ZIGGURAT_TIERS: readonly [number, number, number, number][] = [
  [10.8, 1.35, 10.8, 1.275],
  [8.6, 1.25, 8.6, 2.575],
  [6.6, 1.15, 6.6, 3.775],
  [4.8, 1.05, 4.8, 4.875],
  [3.2, 0.95, 3.2, 5.875],
];

// 4 corner guard braziers on the courtyard platform [x, y, z]
const GUARD_BRAZIER_COORDS: readonly [number, number, number][] = [
  [-6.1, 0.6, -6.1],
  [6.1, 0.6, -6.1],
  [-6.1, 0.6, 6.1],
  [6.1, 0.6, 6.1],
];

export const ChoghaZanbilZiggurat3D: React.FC<ChoghaZanbilZiggurat3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectChoghaZanbil,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const flamesGroupRef = useRef<THREE.Group | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 12 : 24;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 58, groundY, 9.5, 0.9),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Pre-allocate all geometries and materials with deterministic disposal on unmount
  const sharedResources = useMemo(() => {
    const subFoundationGeo = new THREE.BoxGeometry(15.6, 1.0, 15.6);
    const courtyardPlinthGeo = new THREE.BoxGeometry(14.4, 0.6, 14.4);
    const wallLongGeo = new THREE.BoxGeometry(14.2, 0.68, 0.45);
    const wallSideGeo = new THREE.BoxGeometry(0.45, 0.68, 13.5);
    const wallFrontSegmentGeo = new THREE.BoxGeometry(5.1, 0.68, 0.45);

    // 5 طبقات هرمی-پلکانی + نوارهای آجر لعاب‌دار فیروزه‌ای/لاجوردی
    const tierGeos = ZIGGURAT_TIERS.map(
      ([w, h, d]) => new THREE.BoxGeometry(w, h, d),
    );
    const trimGeos = ZIGGURAT_TIERS.map(
      ([w, , d]) => new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16),
    );

    // معبد بالایی اینشوشیناک و طاق کتیبه
    const sanctuaryBodyGeo = new THREE.BoxGeometry(2.15, 1.35, 2.15);
    const sanctuaryRoofGeo = new THREE.BoxGeometry(2.5, 0.28, 2.5);
    const sanctuaryCrowningGeo = new THREE.BoxGeometry(1.5, 0.35, 1.5);
    const gateArchLintelGeo = new THREE.BoxGeometry(2.3, 0.42, 0.95);
    const gateArchPillarGeo = new THREE.BoxGeometry(0.46, 1.75, 0.95);

    // پلکان مرکزی طاق‌دار جبهه ورودی (+Z)
    const stairStepGeo = new THREE.BoxGeometry(1.75, 0.28, 0.56);
    const stairSideWallGeo = new THREE.BoxGeometry(0.28, 0.92, 5.4);
    const cuneiformTabletGeo = new THREE.BoxGeometry(0.75, 0.42, 0.1);

    // ۴ آتشدان نگهبانی گوشه‌های حیاط
    const brazierStandGeo = new THREE.CylinderGeometry(0.32, 0.46, 0.72, 8);
    const brazierBowlGeo = new THREE.CylinderGeometry(0.44, 0.24, 0.4, 8);
    const flameCoreGeo = new THREE.ConeGeometry(0.24, 0.76, 6);

    // ذرات لطیف نور سپر دفاعی (طلایی-لاجوردی)
    const shieldParticleGeo = new THREE.OctahedronGeometry(0.16, 0);

    // متریال‌ها با طیف خشتی و آجر پخته گرم + لعاب فیروزه‌ای و لاجوردی ایلامی
    const subFoundationMat = new THREE.MeshStandardMaterial({
      color: '#7c6248',
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const courtyardMudBrickMat = new THREE.MeshStandardMaterial({
      color: '#b8895a',
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    const warmBakedBrickMat = new THREE.MeshStandardMaterial({
      color: '#c9844c',
      roughness: 0.85,
      metalness: 0.06,
      flatShading: true,
    });
    const ochreBrickMat = new THREE.MeshStandardMaterial({
      color: '#d4945c',
      roughness: 0.82,
      metalness: 0.07,
      flatShading: true,
    });
    const turquoiseGlazeMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#0f766e',
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.25,
    });
    const lapisGlazeMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      emissive: '#1e3a8a',
      emissiveIntensity: 0.34,
      roughness: 0.26,
      metalness: 0.3,
    });
    const goldenReliefMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.38,
      roughness: 0.26,
      metalness: 0.82,
      flatShading: true,
    });
    const bronzeBrazierMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.48,
      metalness: 0.72,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f97316',
      emissiveIntensity: 1.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const particleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fbbf24',
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });

    return {
      subFoundationGeo,
      courtyardPlinthGeo,
      wallLongGeo,
      wallSideGeo,
      wallFrontSegmentGeo,
      tierGeos,
      trimGeos,
      sanctuaryBodyGeo,
      sanctuaryRoofGeo,
      sanctuaryCrowningGeo,
      gateArchLintelGeo,
      gateArchPillarGeo,
      stairStepGeo,
      stairSideWallGeo,
      cuneiformTabletGeo,
      brazierStandGeo,
      brazierBowlGeo,
      flameCoreGeo,
      shieldParticleGeo,
      subFoundationMat,
      courtyardMudBrickMat,
      warmBakedBrickMat,
      ochreBrickMat,
      turquoiseGlazeMat,
      lapisGlazeMat,
      goldenReliefMat,
      bronzeBrazierMat,
      flameMat,
      particleMat,
    };
  }, []);

  // آزادسازی قطعی تمام هندسه‌ها و متریال‌ها هنگام unmount
  useEffect(() => {
    return () => {
      sharedResources.subFoundationGeo.dispose();
      sharedResources.courtyardPlinthGeo.dispose();
      sharedResources.wallLongGeo.dispose();
      sharedResources.wallSideGeo.dispose();
      sharedResources.wallFrontSegmentGeo.dispose();
      sharedResources.tierGeos.forEach((g) => g.dispose());
      sharedResources.trimGeos.forEach((g) => g.dispose());
      sharedResources.sanctuaryBodyGeo.dispose();
      sharedResources.sanctuaryRoofGeo.dispose();
      sharedResources.sanctuaryCrowningGeo.dispose();
      sharedResources.gateArchLintelGeo.dispose();
      sharedResources.gateArchPillarGeo.dispose();
      sharedResources.stairStepGeo.dispose();
      sharedResources.stairSideWallGeo.dispose();
      sharedResources.cuneiformTabletGeo.dispose();
      sharedResources.brazierStandGeo.dispose();
      sharedResources.brazierBowlGeo.dispose();
      sharedResources.flameCoreGeo.dispose();
      sharedResources.shieldParticleGeo.dispose();
      sharedResources.subFoundationMat.dispose();
      sharedResources.courtyardMudBrickMat.dispose();
      sharedResources.warmBakedBrickMat.dispose();
      sharedResources.ochreBrickMat.dispose();
      sharedResources.turquoiseGlazeMat.dispose();
      sharedResources.lapisGlazeMat.dispose();
      sharedResources.goldenReliefMat.dispose();
      sharedResources.bronzeBrazierMat.dispose();
      sharedResources.flameMat.dispose();
      sharedResources.particleMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // رنگ‌بندی طلایی-لاجوردی ذرات سپر دفاعی در InstancedMesh
  useEffect(() => {
    const particlesMesh = particlesMeshRef.current;
    if (!particlesMesh) return;
    for (let i = 0; i < particleCount; i += 1) {
      _zigguratInstColor.set(
        i % 3 === 0 ? '#fbbf24' : i % 3 === 1 ? '#38bdf8' : '#2563eb',
      );
      particlesMesh.setColorAt(i, _zigguratInstColor);
      if (prefersReducedMotion) {
        const angle = (i / particleCount) * Math.PI * 2;
        const r = 5.4 + (i % 3) * 0.65;
        _zigguratInstObj.position.set(
          Math.cos(angle) * r,
          3.4 + (i % 4) * 1.1,
          Math.sin(angle) * r,
        );
        _zigguratInstObj.rotation.set(0.25, angle, 0);
        _zigguratInstObj.scale.set(1, 1, 1);
        _zigguratInstObj.updateMatrix();
        particlesMesh.setMatrixAt(i, _zigguratInstObj.matrix);
      }
    }
    if (particlesMesh.instanceColor) {
      particlesMesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      particlesMesh.instanceMatrix.needsUpdate = true;
    }
  }, [particleCount, prefersReducedMotion]);

  // واکنش به تاریکی شب برای درخشش بیشتر لعاب لاجوردی، مشعل‌ها و ذرات سپر دفاعی
  useEffect(() => {
    sharedResources.flameMat.emissiveIntensity = 1.45 + nightIntensity * 1.5;
    sharedResources.particleMat.emissiveIntensity = 0.95 + nightIntensity * 1.45;
    sharedResources.turquoiseGlazeMat.emissiveIntensity = 0.28 + nightIntensity * 0.65;
    sharedResources.lapisGlazeMat.emissiveIntensity = 0.34 + nightIntensity * 0.72;
    sharedResources.goldenReliefMat.emissiveIntensity = 0.38 + nightIntensity * 0.6;
  }, [nightIntensity, sharedResources]);

  // حلقه انیمیشن Zero-Allocation برای شعله آتشدان‌ها و هاله سپر دفاعی
  useFrame(({ clock }) => {
    if (prefersReducedMotion) return;
    const time = clock.getElapsedTime();

    const flamesGroup = flamesGroupRef.current;
    if (flamesGroup) {
      const children = flamesGroup.children;
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        const flicker = 0.9 + Math.sin(time * 6.8 + i * 1.9) * 0.16;
        child.scale.set(1, flicker, 1);
      }
    }

    const particlesMesh = particlesMeshRef.current;
    if (particlesMesh) {
      for (let i = 0; i < particleCount; i += 1) {
        const layer = i % 3;
        const baseRadius = 6.2 - layer * 1.35;
        const angle = (i / particleCount) * Math.PI * 2 + time * (0.32 + layer * 0.08);
        const radius = baseRadius + Math.sin(time * 0.9 + i) * 0.4;
        const px = Math.cos(angle) * radius;
        const pz = Math.sin(angle) * radius;
        const py = 2.4 + layer * 2.0 + Math.sin(time * 1.4 + i * 0.8) * 0.55;
        const s = 0.8 + Math.sin(time * 2.4 + i) * 0.25;

        _zigguratInstObj.position.set(px, py, pz);
        _zigguratInstObj.rotation.set(time * 0.7 + i, time * 0.55 + i, 0);
        _zigguratInstObj.scale.set(s, s, s);
        _zigguratInstObj.updateMatrix();
        particlesMesh.setMatrixAt(i, _zigguratInstObj.matrix);
      }
      particlesMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = CHOGHA_ZANBIL_MODE_PRESETS[snapshot.zigguratMode];

  const handleOpenDetails = () => {
    if (onSelectChoghaZanbil) {
      onSelectChoghaZanbil();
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
      {/* پی خشتی زیرین منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.subFoundationGeo}
        material={sharedResources.subFoundationMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.75, foundationSample.foundationHeight), 1]}
        castShadow
        receiveShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* سکوی خشتی پیرامونی حیاط مقدس */}
        <mesh
          geometry={sharedResources.courtyardPlinthGeo}
          material={sharedResources.courtyardMudBrickMat}
          position={[0, 0.3, 0]}
          castShadow
          receiveShadow
        />

        {/* حصار کوتاه حیاط مقدس در پیرامون سکو با گشایش دروازه ورودی در جبهه جلو */}
        <mesh
          geometry={sharedResources.wallLongGeo}
          material={sharedResources.warmBakedBrickMat}
          position={[0, 0.94, -6.95]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.wallSideGeo}
          material={sharedResources.warmBakedBrickMat}
          position={[-6.95, 0.94, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.wallSideGeo}
          material={sharedResources.warmBakedBrickMat}
          position={[6.95, 0.94, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.wallFrontSegmentGeo}
          material={sharedResources.warmBakedBrickMat}
          position={[-4.55, 0.94, 6.95]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.wallFrontSegmentGeo}
          material={sharedResources.warmBakedBrickMat}
          position={[4.55, 0.94, 6.95]}
          castShadow
          receiveShadow
        />

        {/* ساختار هرمی-پلکانی ۵ طبقه واقعی با نوارهای آجر لعاب‌دار فیروزه‌ای و لاجوردی */}
        {ZIGGURAT_TIERS.map(([w, h, , cy], idx) => (
          <group key={`tier_${idx}`}>
            <mesh
              geometry={sharedResources.tierGeos[idx]}
              material={
                idx % 2 === 0
                  ? sharedResources.warmBakedBrickMat
                  : sharedResources.ochreBrickMat
              }
              position={[0, cy, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={sharedResources.trimGeos[idx]}
              material={
                idx % 2 === 0
                  ? sharedResources.turquoiseGlazeMat
                  : sharedResources.lapisGlazeMat
              }
              position={[0, cy + h * 0.5 - 0.09, 0]}
              castShadow
            />
            {/* کتیبه‌های آجر لعاب‌دار در جبهه ورودی طبقات */}
            {idx < 4 && (
              <>
                <mesh
                  geometry={sharedResources.cuneiformTabletGeo}
                  material={sharedResources.lapisGlazeMat}
                  position={[-w * 0.28, cy + 0.05, w * 0.5 + 0.04]}
                  castShadow
                />
                <mesh
                  geometry={sharedResources.cuneiformTabletGeo}
                  material={sharedResources.turquoiseGlazeMat}
                  position={[w * 0.28, cy + 0.05, w * 0.5 + 0.04]}
                  castShadow
                />
              </>
            )}
          </group>
        ))}

        {/* طاق ورودی دروازه و پلکان‌های مرکزی جبهه جنوبی (+Z) رو به معبد بالایی */}
        <group position={[0, 0.6, 5.4]}>
          <mesh
            geometry={sharedResources.gateArchPillarGeo}
            material={sharedResources.ochreBrickMat}
            position={[-0.95, 0.875, 0.7]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gateArchPillarGeo}
            material={sharedResources.ochreBrickMat}
            position={[0.95, 0.875, 0.7]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gateArchLintelGeo}
            material={sharedResources.lapisGlazeMat}
            position={[0, 1.88, 0.7]}
            castShadow
          />
        </group>

        {/* ردیف پلکان مرکزی صعود از سکو تا طبقه پنجم */}
        <group position={[0, 0.72, 5.65]}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((stepIdx) => (
            <mesh
              key={`ziggurat_stair_${stepIdx}`}
              geometry={sharedResources.stairStepGeo}
              material={sharedResources.ochreBrickMat}
              position={[0, stepIdx * 0.34, -stepIdx * 0.33]}
              castShadow
              receiveShadow
            />
          ))}
          {[-1, 1].map((side) => (
            <mesh
              key={`stair_parapet_${side}`}
              geometry={sharedResources.stairSideWallGeo}
              material={sharedResources.warmBakedBrickMat}
              position={[side * 0.98, 2.35, -2.35]}
              rotation={[-0.78, 0, 0]}
              castShadow
            />
          ))}
        </group>

        {/* معبد بالایی (معبد اینشوشیناک) بر فراز طبقه پنجم */}
        <group position={[0, 6.35, 0]}>
          <mesh
            geometry={sharedResources.sanctuaryBodyGeo}
            material={sharedResources.ochreBrickMat}
            position={[0, 0.675, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.sanctuaryRoofGeo}
            material={sharedResources.lapisGlazeMat}
            position={[0, 1.48, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.sanctuaryCrowningGeo}
            material={sharedResources.goldenReliefMat}
            position={[0, 1.78, 0]}
            castShadow
          />
        </group>

        {/* ۴ آتشدان نگهبانی در چهار گوشه سکوی حیاط */}
        {GUARD_BRAZIER_COORDS.map(([bx, by, bz], idx) => (
          <group key={`guard_brazier_${idx}`} position={[bx, by, bz]}>
            <mesh
              geometry={sharedResources.brazierStandGeo}
              material={sharedResources.warmBakedBrickMat}
              position={[0, 0.36, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={sharedResources.brazierBowlGeo}
              material={sharedResources.bronzeBrazierMat}
              position={[0, 0.88, 0]}
              castShadow
            />
          </group>
        ))}

        {/* شعله‌های نگهبانی آتشدان‌ها */}
        <group ref={flamesGroupRef}>
          {GUARD_BRAZIER_COORDS.map(([bx, by, bz], idx) => (
            <mesh
              key={`guard_flame_${idx}`}
              geometry={sharedResources.flameCoreGeo}
              material={sharedResources.flameMat}
              position={[bx, by + 1.38, bz]}
            />
          ))}
        </group>

        {/* ذرات نور سپر دفاعی (طلایی-لاجوردی) با InstancedMesh */}
        <instancedMesh
          ref={particlesMeshRef}
          args={[
            sharedResources.shieldParticleGeo,
            sharedResources.particleMat,
            particleCount,
          ]}
          frustumCulled={false}
        />

        {/* برچسب تعاملی فارسی */}
        <WorldHtml position={[0, 9.6, 0]} center>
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
                  🛕 زیگورات چغازنبیل
                </span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-200 font-medium shrink-0">
                {activePreset.titleFa}
              </span>
            </div>

            {/* قدرت دفاعی شهر */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">قدرت دفاعی شهر:</span>
              <span className="font-bold text-amber-300 tabular-nums">
                +{snapshot.cityDefenseBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* کاهش خسارت بحران */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">کاهش خسارت بحران:</span>
              <span className="font-bold text-cyan-300 tabular-nums">
                -{snapshot.crisisDamageReductionPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* هشدار مرمت آجرهای لعاب‌دار */}
            {snapshot.needsBrickRestoration && (
              <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
                <span>⚠️</span>
                <span>
                  نیاز به مرمت آجرهای لعاب‌دار (
                  {snapshot.glazedBrickWearPercent.toLocaleString('fa-IR')}٪)
                </span>
              </div>
            )}

            {/* نشان هم‌افزایی تمدن کهن خوزستان */}
            {snapshot.hasKhuzestanAncientSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-400/40 text-[10px] text-teal-200 font-medium truncate">
                🧱 تمدن کهن خوزستان: شوشتر + چغازنبیل
              </div>
            )}

            {/* نشان هم‌افزایی تخت و نیایشگاه */}
            {snapshot.hasImperialSanctuarySynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
                🛡️ تخت و نیایشگاه: تخت جمشید + چغازنبیل
              </div>
            )}

            <div className="mt-1 text-[9px] text-slate-400 text-center">
              (کلیک برای مدیریت زیگورات و دفاع)
            </div>
          </div>
        </WorldHtml>
      </group>
    </group>
  );
};
