/**
 * @file Persepolis3D.tsx
 * @description 3D Monument for Persepolis / Takht-e Jamshid (تخت جمشید — پارسه)
 * (Roadmap 3, Phase 14 — Opener of Wave 3: Glory & Defense, [جشنواره]).
 * Features:
 * - Sloped rocky & ashlar limestone two-tier elevated terrace conforming via sampleSlopedFoundation.
 * - Symmetrical double monumental staircase with crenellated stone balustrades.
 * - Gate of All Nations (دروازه ملل) with twin portal jambs and stylized guardian winged-bull reliefs.
 * - Apadana Hall with 12 tall fluted stone columns, stone bell bases, and double golden-stone Homa capitals (InstancedMesh).
 * - Ceremonial fire braziers and rising golden-turquoise origin energy particles via InstancedMesh (night-reactive & graphicsQuality-scaled).
 * - Interactive Persian WorldHtml status badge with origin energy boost, 50-city diplomacy bonus, protocol alert, and synergies.
 * - Complete Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  PERSEPOLIS_CEREMONY_PRESETS,
  type PersepolisSnapshot,
} from '../utils/iranShahrPersepolisEngine';

export interface Persepolis3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: PersepolisSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectPersepolis?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _persepolisInstObj = new THREE.Object3D();
const _persepolisInstColor = new THREE.Color();

// 12 Apadana Hall fluted column coordinates (3 rows × 4 columns on the upper terrace)
const APADANA_COLUMN_COORDS: readonly [number, number][] = [
  [-3.6, -2.5],
  [-1.2, -2.5],
  [1.2, -2.5],
  [3.6, -2.5],
  [-3.6, -0.5],
  [-1.2, -0.5],
  [1.2, -0.5],
  [3.6, -0.5],
  [-3.6, 1.5],
  [-1.2, 1.5],
  [1.2, 1.5],
  [3.6, 1.5],
];

// 4 Ceremonial brazier pedestal coordinates
const CEREMONIAL_BRAZIER_COORDS: readonly [number, number, number][] = [
  [-4.7, 1.9, 3.6],
  [4.7, 1.9, 3.6],
  [-5.6, 1.05, 5.2],
  [5.6, 1.05, 5.2],
];

// Crenellation merlons along upper terrace perimeter
const TERRACE_MERLON_COORDS: readonly [number, number][] = [
  [-4.8, -4.1],
  [-3.2, -4.1],
  [-1.6, -4.1],
  [0, -4.1],
  [1.6, -4.1],
  [3.2, -4.1],
  [4.8, -4.1],
  [-5.1, -2.5],
  [-5.1, -0.7],
  [-5.1, 1.1],
  [-5.1, 2.9],
  [5.1, -2.5],
  [5.1, -0.7],
  [5.1, 1.1],
  [5.1, 2.9],
];

export const Persepolis3D: React.FC<Persepolis3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectPersepolis,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const columnsInstRef = useRef<THREE.InstancedMesh | null>(null);
  const basesInstRef = useRef<THREE.InstancedMesh | null>(null);
  const capitalsInstRef = useRef<THREE.InstancedMesh | null>(null);
  const flamesGroupRef = useRef<THREE.Group | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 12 : 24;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 64, groundY, 10.0, 0.95),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Pre-allocate all geometries and materials with deterministic disposal on unmount
  const sharedResources = useMemo(() => {
    // سکوی صخره‌ای زیرین و تراس دوطبقه سنگی
    const rockSubPlinthGeo = new THREE.BoxGeometry(15.2, 1.0, 12.6);
    const tier1TerraceGeo = new THREE.BoxGeometry(14.0, 1.05, 11.2);
    const tier2ApadanaTerraceGeo = new THREE.BoxGeometry(10.6, 0.85, 8.6);
    const forecourtLandingGeo = new THREE.BoxGeometry(5.6, 0.85, 2.4);

    // پلکان دوطرفه متقارن و نرده کنگره‌دار
    const stairStepGeo = new THREE.BoxGeometry(0.42, 0.24, 1.55);
    const stairBalustradeGeo = new THREE.BoxGeometry(3.8, 0.45, 0.22);
    const merlonGeo = new THREE.BoxGeometry(0.36, 0.42, 0.28);

    // دروازه ملل و تندیس نگهبانان استایلیزه
    const gateJambGeo = new THREE.BoxGeometry(0.75, 3.6, 1.15);
    const gateLintelGeo = new THREE.BoxGeometry(3.4, 0.55, 1.25);
    const gateCorniceGeo = new THREE.BoxGeometry(3.8, 0.26, 1.4);
    const guardianBodyGeo = new THREE.BoxGeometry(0.55, 1.15, 0.95);
    const guardianWingGeo = new THREE.BoxGeometry(0.18, 0.85, 0.72);
    const guardianCrownGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.42, 8);

    // ۱۲ ستون شیاردار تالار آپادانا، پایه و سرستون دوگانه هما
    const columnBaseGeo = new THREE.CylinderGeometry(0.46, 0.62, 0.44, 10);
    const columnShaftGeo = new THREE.CylinderGeometry(0.29, 0.35, 4.4, 12);
    const homaCapitalGeo = new THREE.BoxGeometry(1.18, 0.52, 0.58);
    const apadanaBeamGeo = new THREE.BoxGeometry(8.2, 0.32, 0.34);

    // آتشدان‌های تشریفاتی و شعله‌ها
    const brazierBowlGeo = new THREE.CylinderGeometry(0.42, 0.22, 0.55, 8);
    const flameCoreGeo = new THREE.ConeGeometry(0.24, 0.78, 6);

    // ذرات نورانی انرژی مبدأ (طلایی-فیروزه‌ای)
    const particleGeo = new THREE.OctahedronGeometry(0.15, 0);

    // متریال‌ها
    const rockPlinthMat = new THREE.MeshStandardMaterial({
      color: '#6b6359',
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const limestoneTerraceMat = new THREE.MeshStandardMaterial({
      color: '#c7b69b',
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    });
    const carvedStoneMat = new THREE.MeshStandardMaterial({
      color: '#dfd2bc',
      roughness: 0.82,
      metalness: 0.08,
      flatShading: true,
    });
    const gateReliefMat = new THREE.MeshStandardMaterial({
      color: '#b5a284',
      roughness: 0.85,
      metalness: 0.12,
      flatShading: true,
    });
    const goldCapitalMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.86,
      flatShading: true,
    });
    const turquoiseTrimMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#0f766e',
      emissiveIntensity: 0.32,
      roughness: 0.3,
      metalness: 0.25,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#92400e',
      roughness: 0.45,
      metalness: 0.78,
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
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });

    return {
      rockSubPlinthGeo,
      tier1TerraceGeo,
      tier2ApadanaTerraceGeo,
      forecourtLandingGeo,
      stairStepGeo,
      stairBalustradeGeo,
      merlonGeo,
      gateJambGeo,
      gateLintelGeo,
      gateCorniceGeo,
      guardianBodyGeo,
      guardianWingGeo,
      guardianCrownGeo,
      columnBaseGeo,
      columnShaftGeo,
      homaCapitalGeo,
      apadanaBeamGeo,
      brazierBowlGeo,
      flameCoreGeo,
      particleGeo,
      rockPlinthMat,
      limestoneTerraceMat,
      carvedStoneMat,
      gateReliefMat,
      goldCapitalMat,
      turquoiseTrimMat,
      bronzeMat,
      flameMat,
      particleMat,
    };
  }, []);

  // آزادسازی قطعی ۱۰۰٪ منابع GPU در unmount
  useEffect(() => {
    return () => {
      sharedResources.rockSubPlinthGeo.dispose();
      sharedResources.tier1TerraceGeo.dispose();
      sharedResources.tier2ApadanaTerraceGeo.dispose();
      sharedResources.forecourtLandingGeo.dispose();
      sharedResources.stairStepGeo.dispose();
      sharedResources.stairBalustradeGeo.dispose();
      sharedResources.merlonGeo.dispose();
      sharedResources.gateJambGeo.dispose();
      sharedResources.gateLintelGeo.dispose();
      sharedResources.gateCorniceGeo.dispose();
      sharedResources.guardianBodyGeo.dispose();
      sharedResources.guardianWingGeo.dispose();
      sharedResources.guardianCrownGeo.dispose();
      sharedResources.columnBaseGeo.dispose();
      sharedResources.columnShaftGeo.dispose();
      sharedResources.homaCapitalGeo.dispose();
      sharedResources.apadanaBeamGeo.dispose();
      sharedResources.brazierBowlGeo.dispose();
      sharedResources.flameCoreGeo.dispose();
      sharedResources.particleGeo.dispose();
      sharedResources.rockPlinthMat.dispose();
      sharedResources.limestoneTerraceMat.dispose();
      sharedResources.carvedStoneMat.dispose();
      sharedResources.gateReliefMat.dispose();
      sharedResources.goldCapitalMat.dispose();
      sharedResources.turquoiseTrimMat.dispose();
      sharedResources.bronzeMat.dispose();
      sharedResources.flameMat.dispose();
      sharedResources.particleMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // چیدمان ۱۲ ستون شیاردار، پایه سنگی و سرستون دوگانه هما با InstancedMesh
  useEffect(() => {
    const basesMesh = basesInstRef.current;
    const shaftsMesh = columnsInstRef.current;
    const capitalsMesh = capitalsInstRef.current;
    if (!basesMesh || !shaftsMesh || !capitalsMesh) return;

    const terraceTopY = 1.9;
    for (let i = 0; i < APADANA_COLUMN_COORDS.length; i += 1) {
      const [cx, cz] = APADANA_COLUMN_COORDS[i];

      _persepolisInstObj.position.set(cx, terraceTopY + 0.22, cz);
      _persepolisInstObj.rotation.set(0, 0, 0);
      _persepolisInstObj.scale.set(1, 1, 1);
      _persepolisInstObj.updateMatrix();
      basesMesh.setMatrixAt(i, _persepolisInstObj.matrix);

      _persepolisInstObj.position.set(cx, terraceTopY + 2.64, cz);
      _persepolisInstObj.rotation.set(0, 0, 0);
      _persepolisInstObj.scale.set(1, 1, 1);
      _persepolisInstObj.updateMatrix();
      shaftsMesh.setMatrixAt(i, _persepolisInstObj.matrix);

      _persepolisInstObj.position.set(cx, terraceTopY + 5.08, cz);
      _persepolisInstObj.rotation.set(0, i % 2 === 0 ? 0 : Math.PI * 0.5, 0);
      _persepolisInstObj.scale.set(1, 1, 1);
      _persepolisInstObj.updateMatrix();
      capitalsMesh.setMatrixAt(i, _persepolisInstObj.matrix);
    }

    basesMesh.instanceMatrix.needsUpdate = true;
    shaftsMesh.instanceMatrix.needsUpdate = true;
    capitalsMesh.instanceMatrix.needsUpdate = true;
  }, []);

  // تنظیم رنگ‌های طلایی و فیروزه‌ای ذرات نور انرژی مبدأ در InstancedMesh
  useEffect(() => {
    const particlesMesh = particlesMeshRef.current;
    if (!particlesMesh) return;
    for (let i = 0; i < particleCount; i += 1) {
      _persepolisInstColor.set(i % 2 === 0 ? '#fbbf24' : '#2dd4bf');
      particlesMesh.setColorAt(i, _persepolisInstColor);
      if (prefersReducedMotion) {
        const angle = (i / particleCount) * Math.PI * 2;
        const r = 4.6 + (i % 3) * 0.7;
        _persepolisInstObj.position.set(Math.cos(angle) * r, 5.6 + (i % 4) * 0.65, Math.sin(angle) * r);
        _persepolisInstObj.rotation.set(0.3, angle, 0);
        _persepolisInstObj.scale.set(1, 1, 1);
        _persepolisInstObj.updateMatrix();
        particlesMesh.setMatrixAt(i, _persepolisInstObj.matrix);
      }
    }
    if (particlesMesh.instanceColor) {
      particlesMesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      particlesMesh.instanceMatrix.needsUpdate = true;
    }
  }, [particleCount, prefersReducedMotion]);

  // واکنش شدت شبانه بر درخشش سرستون‌ها، مشعل‌ها و ذرات انرژی مبدأ
  useEffect(() => {
    sharedResources.flameMat.emissiveIntensity = 1.45 + nightIntensity * 1.45;
    sharedResources.particleMat.emissiveIntensity = 0.95 + nightIntensity * 1.35;
    sharedResources.goldCapitalMat.emissiveIntensity = 0.35 + nightIntensity * 0.65;
    sharedResources.turquoiseTrimMat.emissiveIntensity = 0.32 + nightIntensity * 0.55;
  }, [nightIntensity, sharedResources]);

  // انیمیشن Zero-Allocation برای مشعل‌ها و ذرات طلایی-فیروزه‌ای انرژی مبدأ
  useFrame(({ clock }) => {
    if (prefersReducedMotion) return;
    const time = clock.getElapsedTime();

    const flamesGroup = flamesGroupRef.current;
    if (flamesGroup) {
      const children = flamesGroup.children;
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        const flicker = 0.9 + Math.sin(time * 6.5 + i * 1.7) * 0.16;
        child.scale.set(1, flicker, 1);
      }
    }

    const particlesMesh = particlesMeshRef.current;
    if (particlesMesh) {
      for (let i = 0; i < particleCount; i += 1) {
        const angle = (i / particleCount) * Math.PI * 2 + time * (0.28 + (i % 3) * 0.06);
        const radius = 4.4 + Math.sin(time * 0.7 + i) * 0.85;
        const px = Math.cos(angle) * radius;
        const pz = Math.sin(angle) * radius - 0.3;
        const py = 5.4 + ((time * 0.65 + i * 0.55) % 3.2);
        const s = 0.75 + Math.sin(time * 2.2 + i) * 0.28;

        _persepolisInstObj.position.set(px, py, pz);
        _persepolisInstObj.rotation.set(time * 0.8 + i, time * 0.6 + i, 0);
        _persepolisInstObj.scale.set(s, s, s);
        _persepolisInstObj.updateMatrix();
        particlesMesh.setMatrixAt(i, _persepolisInstObj.matrix);
      }
      particlesMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = PERSEPOLIS_CEREMONY_PRESETS[snapshot.ceremonyMode];

  const handleOpenDetails = () => {
    if (onSelectPersepolis) {
      onSelectPersepolis();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
    }
  };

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
        handleOpenDetails();
      }}
    >
      {/* سکوی صخره‌ای عمیق منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.rockSubPlinthGeo}
        material={sharedResources.rockPlinthMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[1, Math.max(0.75, foundationSample.foundationHeight), 1]}
        castShadow
        receiveShadow
      />

      <group position={[0, foundationSample.floorLocalY, 0]}>
        {/* طبقه نخست تراس سنگی */}
        <mesh
          geometry={sharedResources.tier1TerraceGeo}
          material={sharedResources.limestoneTerraceMat}
          position={[0, 0.525, 0.2]}
          castShadow
          receiveShadow
        />

        {/* طبقه دوم تراس مرتفع تالار آپادانا */}
        <mesh
          geometry={sharedResources.tier2ApadanaTerraceGeo}
          material={sharedResources.carvedStoneMat}
          position={[0, 1.475, -0.45]}
          castShadow
          receiveShadow
        />

        {/* پاگرد پیشانی دروازه ملل */}
        <mesh
          geometry={sharedResources.forecourtLandingGeo}
          material={sharedResources.carvedStoneMat}
          position={[0, 1.475, 4.75]}
          castShadow
          receiveShadow
        />

        {/* پلکان دوطرفه متقارن (چپ و راست) با نرده‌های سنگی کنگره‌دار */}
        {[-1, 1].map((side) => (
          <group key={`stair_${side}`} position={[side * 4.5, 0.12, 4.8]}>
            {[0, 1, 2, 3, 4, 5, 6].map((stepIdx) => (
              <mesh
                key={stepIdx}
                geometry={sharedResources.stairStepGeo}
                material={sharedResources.carvedStoneMat}
                position={[-side * stepIdx * 0.42, stepIdx * 0.21, 0]}
                castShadow
                receiveShadow
              />
            ))}
            {/* نرده کناری پلکان */}
            <mesh
              geometry={sharedResources.stairBalustradeGeo}
              material={sharedResources.gateReliefMat}
              position={[-side * 1.25, 0.85, 0.88]}
              rotation={[0, 0, -side * 0.44]}
              castShadow
            />
          </group>
        ))}

        {/* کنگره‌های سنگی لبه تراس مرتفع */}
        {TERRACE_MERLON_COORDS.map(([mx, mz], idx) => (
          <mesh
            key={`merlon_${idx}`}
            geometry={sharedResources.merlonGeo}
            material={sharedResources.gateReliefMat}
            position={[mx, 2.08, mz]}
            castShadow
          />
        ))}

        {/* دروازه ملل (دو ستون درگاه سنگی با تندیس‌های نگهبان و کتیبه فیروزه‌ای) */}
        <group position={[0, 1.9, 4.45]}>
          {/* ستون درگاه چپ و راست */}
          {[-1.3, 1.3].map((gx, gIdx) => (
            <group key={`gate_jamb_${gIdx}`} position={[gx, 0, 0]}>
              <mesh
                geometry={sharedResources.gateJambGeo}
                material={sharedResources.carvedStoneMat}
                position={[0, 1.8, 0]}
                castShadow
                receiveShadow
              />
              {/* تندیس نگهبان استایلیزه در پیشانی درگاه */}
              <mesh
                geometry={sharedResources.guardianBodyGeo}
                material={sharedResources.gateReliefMat}
                position={[0, 0.62, 0.72]}
                castShadow
              />
              <mesh
                geometry={sharedResources.guardianWingGeo}
                material={sharedResources.goldCapitalMat}
                position={[gx < 0 ? -0.34 : 0.34, 0.92, 0.62]}
                castShadow
              />
              <mesh
                geometry={sharedResources.guardianCrownGeo}
                material={sharedResources.goldCapitalMat}
                position={[0, 1.36, 0.96]}
                castShadow
              />
            </group>
          ))}

          {/* سردر دروازه ملل با حاشیه فیروزه‌ای */}
          <mesh
            geometry={sharedResources.gateLintelGeo}
            material={sharedResources.limestoneTerraceMat}
            position={[0, 3.65, 0]}
            castShadow
          />
          <mesh
            geometry={sharedResources.gateCorniceGeo}
            material={sharedResources.turquoiseTrimMat}
            position={[0, 4.02, 0]}
            castShadow
          />
        </group>

        {/* تالار آپادانا: ۱۲ ستون شیاردار + ۱۲ پایه + ۱۲ سرستون دوگانه هما با InstancedMesh */}
        <instancedMesh
          ref={basesInstRef}
          args={[
            sharedResources.columnBaseGeo,
            sharedResources.gateReliefMat,
            APADANA_COLUMN_COORDS.length,
          ]}
          castShadow
          receiveShadow
        />
        <instancedMesh
          ref={columnsInstRef}
          args={[
            sharedResources.columnShaftGeo,
            sharedResources.carvedStoneMat,
            APADANA_COLUMN_COORDS.length,
          ]}
          castShadow
          receiveShadow
        />
        <instancedMesh
          ref={capitalsInstRef}
          args={[
            sharedResources.homaCapitalGeo,
            sharedResources.goldCapitalMat,
            APADANA_COLUMN_COORDS.length,
          ]}
          castShadow
        />

        {/* تیرهای افقی تاج تالار آپادانا */}
        {[-2.5, -0.5, 1.5].map((bz, idx) => (
          <mesh
            key={`apadana_beam_${idx}`}
            geometry={sharedResources.apadanaBeamGeo}
            material={sharedResources.bronzeMat}
            position={[0, 7.36, bz]}
            castShadow
          />
        ))}

        {/* پایه‌های برنزی آتشدان‌های تشریفاتی */}
        {CEREMONIAL_BRAZIER_COORDS.map(([bx, by, bz], idx) => (
          <mesh
            key={`brazier_${idx}`}
            geometry={sharedResources.brazierBowlGeo}
            material={sharedResources.bronzeMat}
            position={[bx, by + 0.28, bz]}
            castShadow
          />
        ))}

        {/* شعله‌های تشریفاتی بالای آتشدان‌ها */}
        <group ref={flamesGroupRef}>
          {CEREMONIAL_BRAZIER_COORDS.map(([bx, by, bz], idx) => (
            <mesh
              key={`flame_${idx}`}
              geometry={sharedResources.flameCoreGeo}
              material={sharedResources.flameMat}
              position={[bx, by + 0.85, bz]}
            />
          ))}
        </group>

        {/* ذرات نورانی طلایی-فیروزه‌ای انرژی مبدأ بالای تالار آپادانا */}
        <instancedMesh
          ref={particlesMeshRef}
          args={[sharedResources.particleGeo, sharedResources.particleMat, particleCount]}
          frustumCulled={false}
        />

        {/* برچسب تعاملی فارسی در فضای سه‌بعدی */}
        <WorldHtml position={[0, 10.1, 0]} center>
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
            } min-w-[205px] max-w-[285px]`}
          >
            {/* عنوان بنا */}
            <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 pb-1.5 mb-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-amber-300 font-bold text-xs truncate">
                  🏛️ تخت جمشید (پارسه)
                </span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-medium shrink-0">
                {activePreset.titleFa}
              </span>
            </div>

            {/* جهش انرژی مبدأ */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">جهش انرژی مبدأ:</span>
              <span className="font-bold text-cyan-300 tabular-nums">
                +{snapshot.originEnergyBonusPercent.toLocaleString('fa-IR')}٪
              </span>
            </div>

            {/* اعتبار دیپلماتیک ۵۰ شهر */}
            <div className="flex items-center justify-between gap-2 text-xs py-0.5">
              <span className="text-slate-300">دیپلماسی ۵۰ شهر:</span>
              <span className="font-bold text-amber-300 tabular-nums">
                +{snapshot.diplomacyStandingBonus.toLocaleString('fa-IR')} · -
                {snapshot.diplomacyCostDiscountPercent.toLocaleString('fa-IR')}٪ هزینه
              </span>
            </div>

            {/* هشدار تجدید تشریفات */}
            {snapshot.needsProtocolRenewal && (
              <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
                <span>⚠️</span>
                <span>
                  نیاز به تجدید تشریفات ({snapshot.protocolFatiguePercent.toLocaleString('fa-IR')}٪)
                </span>
              </div>
            )}

            {/* نشان هم‌افزایی میراث هخامنشی */}
            {snapshot.hasAchaemenidLegacySynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
                🏛️ میراث هخامنشی: پاسارگاد + تخت جمشید
              </div>
            )}

            {/* نشان هم‌افزایی شکوه خرد و اقتدار */}
            {snapshot.hasImperialEnlightenmentSynergy && (
              <div className="mt-1 px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-400/40 text-[10px] text-teal-200 font-medium truncate">
                👑 شکوه خرد و اقتدار: تخت جمشید + مراغه + جندی‌شاپور
              </div>
            )}

            <div className="mt-1 text-[9px] text-slate-400 text-center">
              (کلیک برای مدیریت تالار آپادانا)
            </div>
          </div>
        </WorldHtml>
      </group>
    </group>
  );
};
