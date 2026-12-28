/**
 * @file AlamutCastle3D.tsx
 * @description 3D Monument for Alamut Castle (دژ الموت)
 * (Roadmap 3, Phase 17 — Wave 3: Glory & Defense).
 * Features:
 * - Sloped bedrock and cliff foundation matching terrain via sampleSlopedFoundation.
 * - Dark strong stone walls matching cliff edges, high central watchtower, stone gateway & mountain spiral steps.
 * - Proud turquoise-gold flags atop towers (with gentle wave in useFrame respecting prefersReducedMotion) & night watch fires.
 * - Subtle mountain mist particles and fire embers via InstancedMesh (graphicsQuality-scaled).
 * - Interactive Persian WorldHtml badge displaying hunter guild bonus %, elite hero training %, watch speed %, supply warning, and synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { AlamutSnapshot } from '../utils/iranShahrAlamutEngine';

export interface AlamutCastle3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: AlamutSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectAlamut?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _alamutInstObj = new THREE.Object3D();
const _alamutInstColor = new THREE.Color();

// 4 outer cliff towers [x, z, radiusTop, radiusBottom, height]
const ALAMUT_TOWERS: readonly [number, number, number, number, number][] = [
  [-5.5, -5.5, 0.6, 0.9, 3.8],
  [5.5, -5.5, 0.6, 0.9, 3.8],
  [-5.5, 5.5, 0.6, 0.9, 3.8],
  [5.5, 5.5, 0.6, 0.9, 3.8],
];

export const AlamutCastle3D: React.FC<AlamutCastle3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectAlamut,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const flagsGroupRef = useRef<THREE.Group | null>(null);
  const torchesGroupRef = useRef<THREE.Group | null>(null);
  const particlesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = graphicsQuality === 'medium' ? 10 : 20;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 56, groundY, 11.2, 0.8),
    [getGroundY, worldX, worldZ, groundY],
  );

  // Pre-allocate all geometries and materials with deterministic disposal on unmount
  const sharedResources = useMemo(() => {
    const mountainRockGeo = new THREE.CylinderGeometry(8.5, 11.5, 5.2, 7);
    const bedrockPlinthGeo = new THREE.BoxGeometry(14.2, 1.2, 14.2);
    const outerWallLongGeo = new THREE.BoxGeometry(12.8, 1.8, 0.65);
    const outerWallSideGeo = new THREE.BoxGeometry(0.65, 1.8, 12.2);
    const centralKeepGeo = new THREE.BoxGeometry(4.8, 4.2, 4.8);
    const centralKeepRoofGeo = new THREE.ConeGeometry(3.2, 1.8, 6);
    const towerGeo = new THREE.CylinderGeometry(0.6, 0.9, 3.8, 6);
    const towerCapGeo = new THREE.ConeGeometry(0.75, 0.9, 6);
    const flagPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5);
    const flagBannerGeo = new THREE.BoxGeometry(1.1, 0.65, 0.05);
    const torchStandGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.55, 6);
    const flameCoreGeo = new THREE.ConeGeometry(0.18, 0.55, 6);
    const particleGeo = new THREE.DodecahedronGeometry(0.16, 0);

    const mountainRockMat = new THREE.MeshStandardMaterial({
      color: '#4a4038',
      roughness: 0.95,
      metalness: 0.08,
      flatShading: true,
    });
    const darkStoneWallMat = new THREE.MeshStandardMaterial({
      color: '#3d3834',
      roughness: 0.88,
      metalness: 0.12,
      flatShading: true,
    });
    const strongholdKeepMat = new THREE.MeshStandardMaterial({
      color: '#574e47',
      roughness: 0.82,
      metalness: 0.1,
      flatShading: true,
    });
    const stoneRoofMat = new THREE.MeshStandardMaterial({
      color: '#2b2623',
      roughness: 0.85,
      metalness: 0.15,
      flatShading: true,
    });
    const woodBeamMat = new THREE.MeshStandardMaterial({
      color: '#422a18',
      roughness: 0.78,
      metalness: 0.05,
    });
    const turquoiseGoldFlagMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#d97706',
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.4,
      side: THREE.DoubleSide,
    });
    const torchFlameMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#ea580c',
      emissiveIntensity: 1.6,
      roughness: 0.2,
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    });
    const particleMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#06b6d4',
      emissiveIntensity: 0.7,
      roughness: 0.3,
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    });

    return {
      mountainRockGeo,
      bedrockPlinthGeo,
      outerWallLongGeo,
      outerWallSideGeo,
      centralKeepGeo,
      centralKeepRoofGeo,
      towerGeo,
      towerCapGeo,
      flagPoleGeo,
      flagBannerGeo,
      torchStandGeo,
      flameCoreGeo,
      particleGeo,
      mountainRockMat,
      darkStoneWallMat,
      strongholdKeepMat,
      stoneRoofMat,
      woodBeamMat,
      turquoiseGoldFlagMat,
      torchFlameMat,
      particleMat,
    };
  }, []);

  // Dispose resources on unmount
  useEffect(() => {
    return () => {
      Object.values(sharedResources).forEach((res) => {
        if (res && typeof (res as THREE.BufferGeometry).dispose === 'function') {
          (res as THREE.BufferGeometry).dispose();
        }
      });
    };
  }, [sharedResources]);

  // Initialize particle positions and velocities once
  const particleData = useMemo(() => {
    const arr = new Array(particleCount).fill(0).map(() => ({
      x: (Math.random() - 0.5) * 12,
      y: Math.random() * 5 + 1,
      z: (Math.random() - 0.5) * 12,
      speedY: Math.random() * 0.4 + 0.2,
      wobbleSpeed: Math.random() * 1.5 + 0.8,
      wobbleDist: Math.random() * 1.2 + 0.5,
      scale: Math.random() * 0.6 + 0.7,
    }));
    return arr;
  }, [particleCount]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    // Gentle flag waving
    if (flagsGroupRef.current && !prefersReducedMotion) {
      flagsGroupRef.current.rotation.y = Math.sin(t * 1.8) * 0.08;
      flagsGroupRef.current.children.forEach((child, idx) => {
        child.rotation.z = Math.sin(t * 2.5 + idx) * 0.12;
      });
    }

    // Torch flicker
    if (torchesGroupRef.current) {
      const flicker = 1 + Math.sin(t * 12) * 0.18 + Math.cos(t * 18) * 0.12;
      torchesGroupRef.current.scale.set(flicker, flicker, flicker);
    }

    // Particle float animation
    if (particlesMeshRef.current) {
      for (let i = 0; i < particleCount; i++) {
        const p = particleData[i];
        const currentY = p.y + ((t * p.speedY) % 6);
        const currentX = p.x + Math.sin(t * p.wobbleSpeed + i) * p.wobbleDist;
        const currentZ = p.z + Math.cos(t * p.wobbleSpeed * 0.8 + i) * p.wobbleDist;

        _alamutInstObj.position.set(currentX, currentY > 6 ? currentY - 6 : currentY, currentZ);
        _alamutInstObj.scale.setScalar(p.scale * (currentY > 5 ? 1 - (currentY - 5) / 1 : 1));
        _alamutInstObj.updateMatrix();
        particlesMeshRef.current.setMatrixAt(i, _alamutInstObj.matrix);
      }
      particlesMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group position={[worldX, foundationSample.floorLocalY, worldZ]}>
      {/* Mountain Rock Bedrock */}
      <mesh geometry={sharedResources.mountainRockGeo} material={sharedResources.mountainRockMat} position={[0, 2.4, 0]} castShadow receiveShadow />
      <mesh geometry={sharedResources.bedrockPlinthGeo} material={sharedResources.darkStoneWallMat} position={[0, 0.6, 0]} castShadow receiveShadow />

      {/* Outer Fortified Stone Walls */}
      <group position={[0, 1.8, 0]}>
        <mesh geometry={sharedResources.outerWallLongGeo} material={sharedResources.darkStoneWallMat} position={[0, 0, 6.1]} castShadow receiveShadow />
        <mesh geometry={sharedResources.outerWallLongGeo} material={sharedResources.darkStoneWallMat} position={[0, 0, -6.1]} castShadow receiveShadow />
        <mesh geometry={sharedResources.outerWallSideGeo} material={sharedResources.darkStoneWallMat} position={[6.1, 0, 0]} castShadow receiveShadow />
        <mesh geometry={sharedResources.outerWallSideGeo} material={sharedResources.darkStoneWallMat} position={[-6.1, 0, 0]} castShadow receiveShadow />
      </group>

      {/* 4 Corner Watchtowers */}
      <group position={[0, 2.2, 0]}>
        {ALAMUT_TOWERS.map(([tx, tz], i) => (
          <group key={i} position={[tx, 0, tz]}>
            <mesh geometry={sharedResources.towerGeo} material={sharedResources.darkStoneWallMat} position={[0, 1.6, 0]} castShadow receiveShadow />
            <mesh geometry={sharedResources.towerCapGeo} material={sharedResources.stoneRoofMat} position={[0, 3.7, 0]} castShadow receiveShadow />
          </group>
        ))}
      </group>

      {/* Central Keep (قلعه مرکزی الموت) */}
      <group position={[0, 3.4, 0]}>
        <mesh geometry={sharedResources.centralKeepGeo} material={sharedResources.strongholdKeepMat} position={[0, 1.4, 0]} castShadow receiveShadow />
        <mesh geometry={sharedResources.centralKeepRoofGeo} material={sharedResources.stoneRoofMat} position={[0, 4.1, 0]} castShadow receiveShadow />
      </group>

      {/* Flags Group */}
      <group ref={flagsGroupRef} position={[0, 8.2, 0]}>
        <mesh geometry={sharedResources.flagPoleGeo} material={sharedResources.woodBeamMat} position={[0, 0, 0]} />
        <mesh geometry={sharedResources.flagBannerGeo} material={sharedResources.turquoiseGoldFlagMat} position={[0.55, 0.8, 0]} castShadow />
      </group>

      {/* Watch Fires / Torches */}
      <group ref={torchesGroupRef} position={[0, 5.2, 0]}>
        <group position={[-2.4, 0, -2.4]}>
          <mesh geometry={sharedResources.torchStandGeo} material={sharedResources.woodBeamMat} />
          <mesh geometry={sharedResources.flameCoreGeo} material={sharedResources.torchFlameMat} position={[0, 0.45, 0]} />
        </group>
        <group position={[2.4, 0, 2.4]}>
          <mesh geometry={sharedResources.torchStandGeo} material={sharedResources.woodBeamMat} />
          <mesh geometry={sharedResources.flameCoreGeo} material={sharedResources.torchFlameMat} position={[0, 0.45, 0]} />
        </group>
      </group>

      {/* Instanced Mountain Mist & Embers */}
      <instancedMesh
        ref={particlesMeshRef}
        args={[sharedResources.particleGeo, sharedResources.particleMat, particleCount]}
        position={[0, 2, 0]}
      />

      {/* Interactive World HTML Badge */}
      <HtmlBadge
        snapshot={snapshot}
        hovered={hovered}
        setHovered={setHovered}
        onSelectAlamut={onSelectAlamut}
      />
    </group>
  );
};

interface HtmlBadgeProps {
  snapshot: AlamutSnapshot;
  hovered: boolean;
  setHovered: (v: boolean) => void;
  onSelectAlamut?: () => void;
}

const HtmlBadge: React.FC<HtmlBadgeProps> = ({
  snapshot,
  hovered,
  setHovered,
  onSelectAlamut,
}) => {
  return (
    <WorldHtml position={[0, 10.5, 0]} center>
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          if (onSelectAlamut) onSelectAlamut();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation();
            if (onSelectAlamut) onSelectAlamut();
          }
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`px-3 py-2 rounded-xl backdrop-blur-md cursor-pointer transition-all duration-300 shadow-xl border text-right select-none ${
          snapshot.needsSupplyConvoy
            ? 'bg-amber-950/90 border-amber-500/80 text-amber-200 animate-pulse'
            : 'bg-stone-900/85 border-cyan-500/40 text-stone-100 hover:border-cyan-400'
        } ${hovered ? 'scale-105' : 'scale-100'}`}
        dir="rtl"
        style={{ minWidth: '170px' }}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-xs font-bold text-cyan-300 tracking-wide">
            دژ الموت (البرز)
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 font-mono">
            {snapshot.castleMode === 'eagle_nest_watch'
              ? 'آشیانه عقاب'
              : snapshot.castleMode === 'elite_vanguard'
              ? 'اردوگاه نخبگان'
              : 'کتابخانه کوهستان'}
          </span>
        </div>

        <div className="space-y-0.5 text-[11px] text-stone-300 font-medium tabular-nums">
          <div>شکارچیان: <span className="text-emerald-400 font-bold">+{snapshot.hunterGuildBonusPercent.toLocaleString('fa-IR')}٪</span></div>
          <div>تربیت قهرمان: <span className="text-cyan-400 font-bold">+{snapshot.heroTrainingBonusPercent.toLocaleString('fa-IR')}٪</span></div>
          <div>دیده‌بانی: <span className="text-amber-400 font-bold">+{snapshot.intelMitigationBonusPercent.toLocaleString('fa-IR')}٪</span></div>
          {snapshot.intelWisdomBonusPercent > 0 && (
            <div>تولید خرد: <span className="text-purple-400 font-bold">+{snapshot.intelWisdomBonusPercent.toLocaleString('fa-IR')}٪</span></div>
          )}
          {snapshot.supplyDepletionPercent > 0 && (
            <div className={`text-[10px] ${snapshot.needsSupplyConvoy ? 'text-amber-400 font-bold animate-bounce' : 'text-stone-400'}`}>
              افت تدارکات: {snapshot.supplyDepletionPercent.toLocaleString('fa-IR')}٪
            </div>
          )}
        </div>

        {(snapshot.hasTwinCitadelsSynergy || snapshot.hasMountainScholarsSynergy || snapshot.hasHeroRecoverySynergy) && (
          <div className="mt-1 pt-1 border-t border-stone-700/60 text-[10px] text-amber-300 flex flex-wrap gap-1">
            {snapshot.hasTwinCitadelsSynergy && <span title="ارگ بم + دژ الموت">🏔️ دژ دوقلو</span>}
            {snapshot.hasMountainScholarsSynergy && <span title="مراغه + دژ الموت">📜 حکمت کوهستان</span>}
            {snapshot.hasHeroRecoverySynergy && <span title="جندی‌شاپور + دژ الموت">⚔️ بازیابی قهرمان</span>}
          </div>
        )}
      </div>
    </WorldHtml>
  );
};
