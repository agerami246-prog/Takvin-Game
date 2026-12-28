/**
 * @file GundishapurAcademy3D.tsx
 * @description 3D Monument for Gundishapur Academy (Roadmap 3, Phase 13 — Wave 2 Finale).
 * Features:
 * - Stone-brick foundation plinth conforming to terrain slope via sampleSlopedFoundation.
 * - Grand Sasanian vaulted central Iwan with turquoise-lapis tile frieze & arch trim.
 * - Brick Library Dome with turquoise drum and brass/gold finial behind the Iwan.
 * - Four-corner courtyard with central turquoise pool, 4 medicinal herb garden beds,
 *   and surrounding scholar & physician arcade chambers (رواق‌ها و حجره‌ها).
 * - Subtle gold & turquoise knowledge/healing particles via InstancedMesh (scaled by graphicsQuality).
 * - Interactive WorldHtml Persian badge showing lifespan, mortality reduction, scholar wisdom,
 *   restock warning, and active Wave 2 synergy badges.
 * - Complete zero-allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  GUNDISHAPUR_ACADEMY_PRESETS,
  type GundishapurSnapshot,
} from '../utils/iranShahrGundishapurEngine';

export interface GundishapurAcademy3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: GundishapurSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectGundishapur?: () => void;
}

// Pre-allocated at module scope for strict Zero-Allocation inside useFrame
const _gundishapurInstObj = new THREE.Object3D();
const _gundishapurColorGold = new THREE.Color('#fde047');
const _gundishapurColorTurquoise = new THREE.Color('#2dd4bf');

const HERB_BED_POSITIONS: ReadonlyArray<[number, number]> = [
  [-2.6, -2.0],
  [2.6, -2.0],
  [-2.6, 2.5],
  [2.6, 2.5],
];

const ARCADE_WING_BAYS: ReadonlyArray<number> = [-3.0, -1.0, 1.0, 3.0];

export const GundishapurAcademy3D: React.FC<GundishapurAcademy3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  graphicsQuality = 'high',
  onSelectGundishapur,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const poolWaterRef = useRef<THREE.Mesh | null>(null);
  const finialOrbRef = useRef<THREE.Mesh | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 10 : 20;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 56, groundY, 12.0, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Pre-allocate all geometries and materials with deterministic disposal on unmount
  const sharedResources = useMemo(() => {
    // ذرات لطیف نور دانش و شفا
    const particleGeo = new THREE.OctahedronGeometry(0.11, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });

    // سکوی سنگی-آجری پایه
    const basePlinthGeo = new THREE.BoxGeometry(13.2, 0.55, 13.6);
    const courtyardPavingGeo = new THREE.BoxGeometry(12.2, 0.18, 12.6);

    // ایوان بزرگ طاقی مرکزی
    const iwanPierGeo = new THREE.BoxGeometry(1.15, 4.6, 2.8);
    const iwanBackWallGeo = new THREE.BoxGeometry(3.4, 4.4, 0.55);
    const iwanArchVaultGeo = new THREE.CylinderGeometry(1.75, 1.75, 2.75, 14, 1, false, 0, Math.PI);
    const iwanFacadeFrameGeo = new THREE.BoxGeometry(5.8, 1.25, 2.95);
    const iwanTileFriezeGeo = new THREE.BoxGeometry(5.95, 0.48, 3.05);
    const iwanLapisArchTrimGeo = new THREE.TorusGeometry(1.65, 0.12, 8, 18, Math.PI);

    // گنبد آجری کتابخانه پشت ایوان
    const libraryHallGeo = new THREE.BoxGeometry(5.0, 3.4, 3.6);
    const libraryDrumGeo = new THREE.CylinderGeometry(1.95, 2.1, 0.8, 16);
    const libraryDomeGeo = new THREE.SphereGeometry(2.0, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const finialSpireGeo = new THREE.CylinderGeometry(0.05, 0.14, 0.9, 8);
    const finialOrbGeo = new THREE.SphereGeometry(0.2, 10, 8);

    // رواق‌های پیرامونی (حجره‌های حکیمان و پزشکان)
    const arcadeBackWallGeo = new THREE.BoxGeometry(0.45, 2.5, 9.2);
    const arcadeRoofGeo = new THREE.BoxGeometry(1.95, 0.32, 9.4);
    const arcadePillarGeo = new THREE.BoxGeometry(0.36, 2.35, 0.36);
    const arcadeArchBeamGeo = new THREE.BoxGeometry(0.42, 0.42, 2.0);
    const arcadeTileBandGeo = new THREE.BoxGeometry(2.0, 0.22, 9.45);

    // سردر ورودی جنوبی حیاط
    const gateWallGeo = new THREE.BoxGeometry(3.8, 2.4, 0.65);
    const gatePillarGeo = new THREE.BoxGeometry(0.6, 2.9, 0.8);

    // حوضچه آب فیروزه‌ای مرکزی و ۴ باغچه گیاهان دارویی
    const poolRimGeo = new THREE.BoxGeometry(2.9, 0.32, 2.9);
    const poolWaterGeo = new THREE.PlaneGeometry(2.45, 2.45);
    const herbCurbGeo = new THREE.BoxGeometry(2.1, 0.24, 1.85);
    const herbFoliageGeo = new THREE.BoxGeometry(1.85, 0.22, 1.6);
    const herbShrubGeo = new THREE.DodecahedronGeometry(0.34, 0);

    // متریال‌ها با تنوع زبری/فلزیت
    const stonePlinthMat = new THREE.MeshStandardMaterial({
      color: '#78716c',
      roughness: 0.92,
      metalness: 0.05,
    });
    const courtyardStoneMat = new THREE.MeshStandardMaterial({
      color: '#d6c7a9',
      roughness: 0.86,
      metalness: 0.04,
    });
    const sasanianBrickMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.82,
      metalness: 0.08,
    });
    const sasanianWarmBrickMat = new THREE.MeshStandardMaterial({
      color: '#c2410c',
      roughness: 0.84,
      metalness: 0.06,
    });
    const turquoiseTileMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#0f766e',
      emissiveIntensity: 0.38,
      roughness: 0.26,
      metalness: 0.28,
    });
    const lapisTileMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      emissive: '#1e40af',
      emissiveIntensity: 0.32,
      roughness: 0.28,
      metalness: 0.25,
    });
    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0891b2',
      emissiveIntensity: 0.5,
      roughness: 0.14,
      metalness: 0.32,
      transparent: true,
      opacity: 0.92,
    });
    const herbGardenMat = new THREE.MeshStandardMaterial({
      color: '#15803d',
      emissive: '#14532d',
      emissiveIntensity: 0.2,
      roughness: 0.85,
      metalness: 0.04,
    });
    const herbBloomMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 0.28,
      roughness: 0.55,
      metalness: 0.06,
    });
    const goldAccentMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.4,
      roughness: 0.2,
      metalness: 0.9,
    });

    return {
      particleGeo,
      particleMat,
      basePlinthGeo,
      courtyardPavingGeo,
      iwanPierGeo,
      iwanBackWallGeo,
      iwanArchVaultGeo,
      iwanFacadeFrameGeo,
      iwanTileFriezeGeo,
      iwanLapisArchTrimGeo,
      libraryHallGeo,
      libraryDrumGeo,
      libraryDomeGeo,
      finialSpireGeo,
      finialOrbGeo,
      arcadeBackWallGeo,
      arcadeRoofGeo,
      arcadePillarGeo,
      arcadeArchBeamGeo,
      arcadeTileBandGeo,
      gateWallGeo,
      gatePillarGeo,
      poolRimGeo,
      poolWaterGeo,
      herbCurbGeo,
      herbFoliageGeo,
      herbShrubGeo,
      stonePlinthMat,
      courtyardStoneMat,
      sasanianBrickMat,
      sasanianWarmBrickMat,
      turquoiseTileMat,
      lapisTileMat,
      poolWaterMat,
      herbGardenMat,
      herbBloomMat,
      goldAccentMat,
    };
  }, []);

  // آزادسازی قطعی ۱۰۰٪ منابع GPU در unmount
  useEffect(() => {
    return () => {
      sharedResources.particleGeo.dispose();
      sharedResources.particleMat.dispose();
      sharedResources.basePlinthGeo.dispose();
      sharedResources.courtyardPavingGeo.dispose();
      sharedResources.iwanPierGeo.dispose();
      sharedResources.iwanBackWallGeo.dispose();
      sharedResources.iwanArchVaultGeo.dispose();
      sharedResources.iwanFacadeFrameGeo.dispose();
      sharedResources.iwanTileFriezeGeo.dispose();
      sharedResources.iwanLapisArchTrimGeo.dispose();
      sharedResources.libraryHallGeo.dispose();
      sharedResources.libraryDrumGeo.dispose();
      sharedResources.libraryDomeGeo.dispose();
      sharedResources.finialSpireGeo.dispose();
      sharedResources.finialOrbGeo.dispose();
      sharedResources.arcadeBackWallGeo.dispose();
      sharedResources.arcadeRoofGeo.dispose();
      sharedResources.arcadePillarGeo.dispose();
      sharedResources.arcadeArchBeamGeo.dispose();
      sharedResources.arcadeTileBandGeo.dispose();
      sharedResources.gateWallGeo.dispose();
      sharedResources.gatePillarGeo.dispose();
      sharedResources.poolRimGeo.dispose();
      sharedResources.poolWaterGeo.dispose();
      sharedResources.herbCurbGeo.dispose();
      sharedResources.herbFoliageGeo.dispose();
      sharedResources.herbShrubGeo.dispose();
      sharedResources.stonePlinthMat.dispose();
      sharedResources.courtyardStoneMat.dispose();
      sharedResources.sasanianBrickMat.dispose();
      sharedResources.sasanianWarmBrickMat.dispose();
      sharedResources.turquoiseTileMat.dispose();
      sharedResources.lapisTileMat.dispose();
      sharedResources.poolWaterMat.dispose();
      sharedResources.herbGardenMat.dispose();
      sharedResources.herbBloomMat.dispose();
      sharedResources.goldAccentMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // تنظیم رنگ ذرات طلایی-فیروزه‌ای هنگام مقداردهی
  useEffect(() => {
    const mesh = particlesMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < particleCount; i += 1) {
      mesh.setColorAt(
        i,
        i % 2 === 0 ? _gundishapurColorGold : _gundishapurColorTurquoise,
      );
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [particleCount]);

  // چیدمان اولیه ذرات برای حالت prefersReducedMotion
  useEffect(() => {
    const mesh = particlesMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < particleCount; i += 1) {
      const angle = (i / particleCount) * Math.PI * 2;
      const radius = 1.6 + (i % 3) * 0.7;
      _gundishapurInstObj.position.set(
        Math.cos(angle) * radius,
        1.5 + (i % 4) * 0.65,
        0.5 + Math.sin(angle) * radius,
      );
      _gundishapurInstObj.rotation.set(0.3, angle, 0.2);
      _gundishapurInstObj.scale.set(0.9, 0.9, 0.9);
      _gundishapurInstObj.updateMatrix();
      mesh.setMatrixAt(i, _gundishapurInstObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [particleCount]);

  // تنظیم شدت درخشش شبانه کاشی‌ها، حوضچه و ذرات دانش
  useEffect(() => {
    sharedResources.particleMat.emissiveIntensity = 0.85 + nightIntensity * 0.85;
    sharedResources.turquoiseTileMat.emissiveIntensity = 0.35 + nightIntensity * 0.5;
    sharedResources.lapisTileMat.emissiveIntensity = 0.32 + nightIntensity * 0.45;
    sharedResources.poolWaterMat.emissiveIntensity = 0.45 + nightIntensity * 0.55;
    sharedResources.goldAccentMat.emissiveIntensity = 0.4 + nightIntensity * 0.6;
  }, [nightIntensity, sharedResources]);

  // حلقه انیمیشن کاملاً Zero-Allocation با رعایت prefersReducedMotion
  useFrame(({ clock }) => {
    if (prefersReducedMotion) return;
    const time = clock.getElapsedTime();

    if (poolWaterRef.current) {
      poolWaterRef.current.position.y = 0.35 + Math.sin(time * 1.4) * 0.015;
    }
    if (finialOrbRef.current) {
      finialOrbRef.current.rotation.y = time * 0.6;
    }

    const mesh = particlesMeshRef.current;
    if (mesh) {
      for (let i = 0; i < particleCount; i += 1) {
        const orbitAngle = (i / particleCount) * Math.PI * 2 + time * (0.28 + (i % 3) * 0.07);
        const radius = 1.45 + Math.sin(time * 0.7 + i) * 0.75 + (i % 2) * 0.55;
        const px = Math.cos(orbitAngle) * radius;
        const pz = 0.35 + Math.sin(orbitAngle) * radius;
        const py = 1.35 + ((time * 0.45 + i * 0.37) % 3.2);

        _gundishapurInstObj.position.set(px, py, pz);
        _gundishapurInstObj.rotation.set(time * 0.6 + i, time * 0.8 + i, 0);
        const scaleVal = 0.75 + Math.sin(time * 2.2 + i * 1.3) * 0.25;
        _gundishapurInstObj.scale.set(scaleVal, scaleVal, scaleVal);
        _gundishapurInstObj.updateMatrix();
        mesh.setMatrixAt(i, _gundishapurInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = GUNDISHAPUR_ACADEMY_PRESETS[snapshot.academyMode];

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
        if (onSelectGundishapur) {
          onSelectGundishapur();
        } else if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
        }
      }}
    >
      {/* سکوی سنگی-آجری منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.basePlinthGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.6, foundationSample.foundationHeight), 1]}
        castShadow
        receiveShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* کف‌فرش سنگ‌تراش صحن دانشگاه */}
        <mesh
          geometry={sharedResources.courtyardPavingGeo}
          material={sharedResources.courtyardStoneMat}
          position={[0, 0.09, 0]}
          receiveShadow
        />

        {/* ایوان بزرگ و بلند طاقی مرکزی در ضلع شمالی حیاط */}
        <group position={[0, 0.18, -3.55]}>
          {/* دو جرز آجری ساسانی ایوان */}
          <mesh
            geometry={sharedResources.iwanPierGeo}
            material={sharedResources.sasanianBrickMat}
            position={[-2.25, 2.3, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.iwanPierGeo}
            material={sharedResources.sasanianBrickMat}
            position={[2.25, 2.3, 0]}
            castShadow
            receiveShadow
          />
          {/* دیوار پس‌زمینه ایوان */}
          <mesh
            geometry={sharedResources.iwanBackWallGeo}
            material={sharedResources.sasanianWarmBrickMat}
            position={[0, 2.2, -1.1]}
            castShadow
            receiveShadow
          />
          {/* تاق گهواره‌ای ایوان */}
          <mesh
            geometry={sharedResources.iwanArchVaultGeo}
            material={sharedResources.sasanianBrickMat}
            position={[0, 2.85, 0]}
            rotation={[Math.PI / 2, 0, Math.PI / 2]}
            castShadow
          />
          {/* قاب سردر مستطیلی بالای ایوان */}
          <mesh
            geometry={sharedResources.iwanFacadeFrameGeo}
            material={sharedResources.sasanianWarmBrickMat}
            position={[0, 4.95, 0]}
            castShadow
          />
          {/* کتیبه کاشی فیروزه‌ای و لاجوردی ایوان */}
          <mesh
            geometry={sharedResources.iwanTileFriezeGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 5.42, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.iwanLapisArchTrimGeo}
            material={sharedResources.lapisTileMat}
            position={[0, 2.85, 1.42]}
          />
        </group>

        {/* تالار و گنبد آجری کتابخانه بزرگ پشت ایوان */}
        <group position={[0, 0.18, -5.65]}>
          <mesh
            geometry={sharedResources.libraryHallGeo}
            material={sharedResources.sasanianBrickMat}
            position={[0, 1.7, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.libraryDrumGeo}
            material={sharedResources.turquoiseTileMat}
            position={[0, 3.7, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.libraryDomeGeo}
            material={sharedResources.sasanianWarmBrickMat}
            position={[0, 4.0, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.finialSpireGeo}
            material={sharedResources.goldAccentMat}
            position={[0, 6.25, 0]}
            castShadow
          />
          <mesh
            ref={finialOrbRef}
            geometry={sharedResources.finialOrbGeo}
            material={sharedResources.goldAccentMat}
            position={[0, 6.72, 0]}
          />
        </group>

        {/* رواق پیرامونی غربی و شرقی (حجره‌های حکیمان و پزشکان) */}
        {([-4.85, 4.85] as const).map((wingX, wingIdx) => {
          const isLeft = wingIdx === 0;
          const wallOffsetX = isLeft ? -0.78 : 0.78;
          const pillarOffsetX = isLeft ? 0.78 : -0.78;
          return (
            <group key={wingX} position={[wingX, 0.18, 0.55]}>
              <mesh
                geometry={sharedResources.arcadeBackWallGeo}
                material={sharedResources.sasanianBrickMat}
                position={[wallOffsetX, 1.25, 0]}
                castShadow
                receiveShadow
              />
              <mesh
                geometry={sharedResources.arcadeRoofGeo}
                material={sharedResources.sasanianWarmBrickMat}
                position={[0, 2.58, 0]}
                castShadow
              />
              <mesh
                geometry={sharedResources.arcadeTileBandGeo}
                material={sharedResources.lapisTileMat}
                position={[0, 2.75, 0]}
              />
              {ARCADE_WING_BAYS.map((bayZ, idx) => (
                <group key={idx} position={[pillarOffsetX, 0, bayZ]}>
                  <mesh
                    geometry={sharedResources.arcadePillarGeo}
                    material={sharedResources.courtyardStoneMat}
                    position={[0, 1.18, 0]}
                    castShadow
                  />
                  {idx < ARCADE_WING_BAYS.length - 1 && (
                    <mesh
                      geometry={sharedResources.arcadeArchBeamGeo}
                      material={sharedResources.turquoiseTileMat}
                      position={[0, 2.24, 1.0]}
                    />
                  )}
                </group>
              ))}
            </group>
          );
        })}

        {/* سردر ورودی جنوبی حیاط */}
        <group position={[0, 0.18, 5.25]}>
          <mesh
            geometry={sharedResources.gateWallGeo}
            material={sharedResources.sasanianBrickMat}
            position={[-3.3, 1.2, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gateWallGeo}
            material={sharedResources.sasanianBrickMat}
            position={[3.3, 1.2, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gatePillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[-1.35, 1.45, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gatePillarGeo}
            material={sharedResources.turquoiseTileMat}
            position={[1.35, 1.45, 0]}
            castShadow
          />
        </group>

        {/* حوضچه آب فیروزه‌ای در مرکز صحن حیاط */}
        <group position={[0, 0.18, 0.35]}>
          <mesh
            geometry={sharedResources.poolRimGeo}
            material={sharedResources.courtyardStoneMat}
            position={[0, 0.16, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            ref={poolWaterRef}
            geometry={sharedResources.poolWaterGeo}
            material={sharedResources.poolWaterMat}
            position={[0, 0.35, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
        </group>

        {/* ۴ باغچه گیاهان دارویی در چهارگوشه حیاط */}
        {HERB_BED_POSITIONS.map(([bx, bz], idx) => (
          <group key={idx} position={[bx, 0.18, bz]}>
            <mesh
              geometry={sharedResources.herbCurbGeo}
              material={sharedResources.courtyardStoneMat}
              position={[0, 0.12, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={sharedResources.herbFoliageGeo}
              material={sharedResources.herbGardenMat}
              position={[0, 0.24, 0]}
              receiveShadow
            />
            <mesh
              geometry={sharedResources.herbShrubGeo}
              material={sharedResources.herbBloomMat}
              position={[-0.45, 0.45, -0.25]}
              castShadow
            />
            <mesh
              geometry={sharedResources.herbShrubGeo}
              material={sharedResources.herbGardenMat}
              position={[0.45, 0.42, 0.25]}
              castShadow
            />
          </group>
        ))}

        {/* ذرات لطیف نور دانش و شفا (طلایی-فیروزه‌ای) در صحن حیاط */}
        <instancedMesh
          ref={particlesMeshRef}
          args={[sharedResources.particleGeo, sharedResources.particleMat, particleCount]}
          frustumCulled={false}
        />

        {/* برچسب تعاملی فارسی در فضای سه‌بعدی */}
        <WorldHtml position={[0, 8.2, -2.5]} center>
          <div
            dir="rtl"
            onClick={(e) => {
              e.stopPropagation();
              if (onSelectGundishapur) {
                onSelectGundishapur();
              } else if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
              }
            }}
            className={`pointer-events-auto select-none px-3.5 py-2.5 rounded-2xl shadow-2xl transition-all duration-200 cursor-pointer border ${
              hovered
                ? 'bg-teal-950/95 border-teal-400 text-white scale-105 ring-2 ring-teal-400/50'
                : 'bg-slate-950/92 border-teal-500/45 text-slate-100 hover:border-teal-400'
            } min-w-[210px] max-w-[290px]`}
          >
            {/* عنوان بنا */}
            <div className="flex items-center justify-between gap-2 border-b border-teal-500/30 pb-1.5 mb-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-teal-300 font-bold text-xs truncate">
                  🏛️ دانشگاه جندی‌شاپور
                </span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-teal-500/20 text-teal-200 font-medium shrink-0">
                {activePreset.titleFa}
              </span>
            </div>

            {/* افزایش طول عمر */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">افزایش طول عمر:</span>
              <span className="font-bold text-emerald-300 tabular-nums">
                +{snapshot.lifespanBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* کاهش مرگ‌ومیر */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">کاهش مرگ‌ومیر:</span>
              <span className="font-bold text-cyan-300 tabular-nums">
                -{snapshot.mortalityReductionPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* پرورش دانشمندان */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">پرورش دانشمندان:</span>
              <span className="font-bold text-amber-300 tabular-nums">
                +{snapshot.scholarWisdomBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {snapshot.seasonalIllnessImmune && (
              <div className="mt-1 text-[11px] text-emerald-300 font-medium flex items-center gap-1">
                <span>🛡️</span>
                <span>مصونیت کامل از بیماری فصلی</span>
              </div>
            )}

            {/* هشدار تجدید ذخایر دارویی */}
            {snapshot.needsRestock && (
              <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/85 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
                <span>⚠️</span>
                <span>
                  نیاز به تجدید ذخایر دارویی ({snapshot.herbariumDepletionPercent.toLocaleString('fa-IR')}٪)
                </span>
              </div>
            )}

            {/* نشان‌های هم‌افزایی فعال */}
            {snapshot.hasHerbalGardenSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] text-emerald-200 font-medium truncate">
                🌿 باغ دارویی پاسارگاد + جندی‌شاپور
              </div>
            )}
            {snapshot.hasGrandAcademySynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
                📜 محفل دانش مراغه + جندی‌شاپور
              </div>
            )}
            {snapshot.hasWave2GoldenAgeSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] text-cyan-200 font-medium truncate">
                👑 عصر طلایی آب و دانش ایران‌شهر
              </div>
            )}

            <div className="mt-1 text-[9px] text-slate-400 text-center">
              (کلیک برای مدیریت دانشگاه)
            </div>
          </div>
        </WorldHtml>
      </group>
    </group>
  );
};
