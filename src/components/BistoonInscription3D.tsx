/**
 * @file BistoonInscription3D.tsx
 * @description 3D Monument for Bistoon Inscription (کتیبه بیستون)
 * (Roadmap 3, Phase 23 — Wave 4: Ancient Ritual & Culture, Milestone 103/200 / 51.5%).
 * Features:
 * - Layered limestone mountain cliff massif grounded via sampleSlopedFoundation.
 * - Carved trilingual relief panel niche with 3 distinct cuneiform inscription columns
 *   (Old Persian, Elamite, Babylonian) rendered cleanly via InstancedMesh.
 * - Sculpted Winged Stone Emblem (نشان بالدار سنگی) crowning the inscription niche.
 * - Stylized low-poly Achaemenid royal frieze figures inside the carved relief recess.
 * - Ceremonial night-lit stone torches/braziers responding to nightIntensity.
 * - Drifting sunlit gold & turquoise dust motes via InstancedMesh (graphicsQuality-scaled).
 * - Interactive Persian WorldHtml badge displaying diplomatic standing, wisdom,
 *   law/tech discovery speed, cliff weathering warning, and active monument synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  BISTOON_MODE_PRESETS,
  type BistoonSnapshot,
} from '../utils/iranShahrBistoonEngine';

export interface BistoonInscription3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: BistoonSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectBistoon?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _bistoonInstObj = new THREE.Object3D();
const _bistoonInstColor = new THREE.Color();

// Stratified mountain cliff rock masses (offsetX, offsetY, offsetZ, scaleX, scaleY, scaleZ, rotY)
const CLIFF_LAYERS: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
  [0, 6.4, -3.4, 15.8, 13.0, 6.8, 0.0],
  [-6.8, 5.2, -2.9, 6.8, 10.6, 5.6, 0.22],
  [6.9, 5.5, -2.8, 6.9, 11.2, 5.8, -0.18],
  [-4.2, 11.4, -3.8, 6.2, 5.4, 4.9, -0.14],
  [3.6, 12.1, -4.1, 7.0, 6.0, 5.2, 0.16],
  [0.2, 14.3, -4.6, 5.8, 4.8, 4.2, 0.05],
  [-9.5, 2.8, -1.8, 4.4, 5.8, 4.4, 0.35],
  [9.6, 3.0, -1.6, 4.6, 6.2, 4.5, -0.32],
];

// Stylized relief figures inside the carved stone frame
const RELIEF_FIGURES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2.6, 0.96, 1.08, 1.0],
  [-1.1, 0.88, 0.88, 0.88],
  [0.1, 0.88, 0.84, 0.84],
  [1.2, 0.86, 0.82, 0.82],
  [2.3, 0.86, 0.82, 0.82],
];

// Three trilingual cuneiform column centers (Old Persian, Elamite, Babylonian)
const COLUMN_X_OFFSETS: readonly number[] = [-3.05, 0, 3.05];
const GLYPHS_PER_COLUMN = 16; // 3 columns * 16 = 48 instanced etched lines

// Ceremonial entrance torches / stone braziers
const TORCH_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-5.6, 3.1],
  [5.6, 3.1],
  [-8.6, 4.8],
  [8.6, 4.8],
];

// Wing feather tiers for the sculpted Winged Stone Emblem (نشان بالدار سنگی)
const WING_FEATHER_OFFSETS: readonly number[] = [0.65, 1.15, 1.65, 2.15, 2.65];

export const BistoonInscription3D: React.FC<BistoonInscription3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectBistoon,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);
  const dustMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cuneiformMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const emblemRef = useRef<THREE.Group | null>(null);
  const flameMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const torchFlameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const inscriptionGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const emblemGoldMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const dustCount = graphicsQuality === 'medium' ? 16 : 34;
  const totalGlyphCount = COLUMN_X_OFFSETS.length * GLYPHS_PER_COLUMN;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 60, groundY, 12.2, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  const sharedResources = useMemo(() => {
    // Stepped ceremonial terrace & mountain cliff rocks
    const lowerTerraceGeo = new THREE.BoxGeometry(22.4, 0.72, 13.8);
    const upperLedgeGeo = new THREE.BoxGeometry(16.6, 0.56, 7.2);
    const stairStepGeo = new THREE.BoxGeometry(7.2, 0.28, 1.5);
    const cliffBlockGeo = new THREE.DodecahedronGeometry(0.64, 0);
    const cliffStrataGeo = new THREE.BoxGeometry(15.2, 0.68, 5.2);

    // Carved Achaemenid relief frame & recessed sandstone tablet
    const reliefFrameOuterGeo = new THREE.BoxGeometry(10.8, 7.9, 1.35);
    const reliefBackingGeo = new THREE.BoxGeometry(9.6, 6.75, 0.62);
    const reliefUpperPanelGeo = new THREE.BoxGeometry(8.9, 2.35, 0.28);
    const reliefDividerGeo = new THREE.BoxGeometry(0.22, 3.65, 0.34);
    const reliefLedgeGeo = new THREE.BoxGeometry(11.3, 0.48, 1.85);
    const reliefColumnBaseGeo = new THREE.BoxGeometry(2.65, 3.45, 0.26);

    // Stylized royal relief figures
    const figureBodyGeo = new THREE.BoxGeometry(0.46, 1.12, 0.22);
    const figureHeadGeo = new THREE.SphereGeometry(0.18, 7, 6);
    const figureCrownGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.24, 6);
    const figureStaffGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.55, 5);

    // Sculpted Winged Stone Emblem (نشان بالدار سنگی / فَرَوَهَر)
    const emblemRingGeo = new THREE.TorusGeometry(0.48, 0.09, 6, 14);
    const emblemCoreGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.62, 6);
    const emblemCrownGeo = new THREE.ConeGeometry(0.22, 0.38, 6);
    const emblemFeatherGeo = new THREE.BoxGeometry(0.42, 0.86, 0.16);
    const emblemTailGeo = new THREE.BoxGeometry(0.32, 0.72, 0.16);

    // Ceremonial stone torches / braziers
    const torchPillarGeo = new THREE.CylinderGeometry(0.26, 0.4, 1.65, 6);
    const torchBowlGeo = new THREE.CylinderGeometry(0.52, 0.24, 0.34, 8);
    const torchFlameGeo = new THREE.ConeGeometry(0.32, 0.92, 6);

    // Instanced etched cuneiform line bars & drifting luminous motes
    const cuneiformBarGeo = new THREE.BoxGeometry(1.9, 0.085, 0.08);
    const dustParticleGeo = new THREE.OctahedronGeometry(0.085, 0);

    // Low-poly PBR materials with strong roughness/metalness contrast (>= 0.25)
    const cliffRockDarkMat = new THREE.MeshStandardMaterial({
      color: '#4f4a44',
      roughness: 0.95,
      metalness: 0.04,
      flatShading: true,
    });
    const cliffLimestoneMat = new THREE.MeshStandardMaterial({
      color: '#8f826f',
      roughness: 0.89,
      metalness: 0.05,
      flatShading: true,
    });
    const reliefFrameMat = new THREE.MeshStandardMaterial({
      color: '#c9b38f',
      roughness: 0.68,
      metalness: 0.08,
      flatShading: true,
    });
    const reliefRecessMat = new THREE.MeshStandardMaterial({
      color: '#6b5a45',
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    const turquoiseTrimMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      roughness: 0.28,
      metalness: 0.35,
    });
    const emblemGoldMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      emissive: '#d97706',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.9,
    });
    const inscriptionGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.42,
      roughness: 0.32,
      metalness: 0.45,
      toneMapped: false,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#7c4d25',
      roughness: 0.34,
      metalness: 0.8,
    });
    const torchFlameMat = new THREE.MeshStandardMaterial({
      color: '#fdba74',
      emissive: '#f97316',
      emissiveIntensity: 1.55,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const dustParticleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 1.05,
      roughness: 0.24,
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    });

    return {
      lowerTerraceGeo,
      upperLedgeGeo,
      stairStepGeo,
      cliffBlockGeo,
      cliffStrataGeo,
      reliefFrameOuterGeo,
      reliefBackingGeo,
      reliefUpperPanelGeo,
      reliefDividerGeo,
      reliefLedgeGeo,
      reliefColumnBaseGeo,
      figureBodyGeo,
      figureHeadGeo,
      figureCrownGeo,
      figureStaffGeo,
      emblemRingGeo,
      emblemCoreGeo,
      emblemCrownGeo,
      emblemFeatherGeo,
      emblemTailGeo,
      torchPillarGeo,
      torchBowlGeo,
      torchFlameGeo,
      cuneiformBarGeo,
      dustParticleGeo,
      cliffRockDarkMat,
      cliffLimestoneMat,
      reliefFrameMat,
      reliefRecessMat,
      turquoiseTrimMat,
      emblemGoldMat,
      inscriptionGlowMat,
      bronzeMat,
      torchFlameMat,
      dustParticleMat,
    };
  }, []);

  useEffect(() => {
    torchFlameMatRef.current = sharedResources.torchFlameMat;
    inscriptionGlowMatRef.current = sharedResources.inscriptionGlowMat;
    emblemGoldMatRef.current = sharedResources.emblemGoldMat;
  }, [sharedResources]);

  // Deterministic GPU cleanup on unmount
  useEffect(() => {
    return () => {
      Object.values(sharedResources).forEach((res) => {
        if (res && typeof (res as THREE.BufferGeometry).dispose === 'function') {
          (res as THREE.BufferGeometry).dispose();
        }
      });
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  // Populate 3 trilingual cuneiform inscription columns once using InstancedMesh
  useEffect(() => {
    const mesh = cuneiformMeshRef.current;
    if (!mesh) return;
    let instanceIdx = 0;
    for (let col = 0; col < COLUMN_X_OFFSETS.length; col += 1) {
      const colX = COLUMN_X_OFFSETS[col];
      for (let row = 0; row < GLYPHS_PER_COLUMN; row += 1) {
        const y = 1.65 - row * 0.195;
        const hash = Math.sin((col * 17 + row * 31) * 1.37) * 0.5 + 0.5;
        const widthScale = 0.65 + hash * 0.45;
        _bistoonInstObj.position.set(colX, y, 0.42);
        _bistoonInstObj.rotation.set(0, 0, 0);
        _bistoonInstObj.scale.set(widthScale, 1, 1);
        _bistoonInstObj.updateMatrix();
        mesh.setMatrixAt(instanceIdx, _bistoonInstObj.matrix);

        // Distinguish Old Persian (gold), Elamite (warm ivory), Babylonian (turquoise) subtly
        if (col === 0) {
          _bistoonInstColor.set('#fde68a');
        } else if (col === 1) {
          _bistoonInstColor.set('#fef3c7');
        } else {
          _bistoonInstColor.set('#7dd3fc');
        }
        mesh.setColorAt(instanceIdx, _bistoonInstColor);
        instanceIdx += 1;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, []);

  // Deterministic luminous gold/turquoise dust mote seeds drifting across the relief face
  const dustSeeds = useMemo(() => {
    const seeds: Array<{
      baseX: number;
      baseY: number;
      baseZ: number;
      phase: number;
      speed: number;
      scale: number;
      isTurquoise: boolean;
    }> = [];
    for (let i = 0; i < dustCount; i += 1) {
      const f = (i + 1) * 0.6180339;
      const frac = f - Math.floor(f);
      seeds.push({
        baseX: -4.4 + (((i * 29) % 100) / 100) * 8.8,
        baseY: 2.2 + (((i * 41) % 100) / 100) * 6.8,
        baseZ: 0.4 + frac * 3.1,
        phase: (i * 0.43) % (Math.PI * 2),
        speed: 0.32 + (((i * 17) % 100) / 100) * 0.42,
        scale: 0.55 + (((i * 23) % 100) / 100) * 0.7,
        isTurquoise: i % 3 === 0,
      });
    }
    return seeds;
  }, [dustCount]);

  useEffect(() => {
    const mesh = dustMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < dustCount; i += 1) {
      const seed = dustSeeds[i];
      if (seed.isTurquoise) {
        _bistoonInstColor.set('#38bdf8');
      } else {
        _bistoonInstColor.set('#fbbf24');
      }
      mesh.setColorAt(i, _bistoonInstColor);

      if (prefersReducedMotion) {
        _bistoonInstObj.position.set(seed.baseX, seed.baseY, seed.baseZ);
        _bistoonInstObj.rotation.set(0, seed.phase, 0);
        _bistoonInstObj.scale.setScalar(seed.scale);
        _bistoonInstObj.updateMatrix();
        mesh.setMatrixAt(i, _bistoonInstObj.matrix);
      }
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [dustCount, dustSeeds, prefersReducedMotion]);

  const modeGlowScale =
    snapshot.inscriptionMode === 'royal_proclamation'
      ? 1.24
      : snapshot.inscriptionMode === 'eternal_stone_archive'
        ? 1.05
        : 1.0;
  const reliefHealth = Math.max(0.6, 1.0 - (snapshot.cliffWeatheringPercent / 100) * 0.4);

  // Strict Zero-Allocation useFrame loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );
    const flicker = prefersReducedMotion
      ? 1
      : 0.93 + Math.sin(t * 7.6) * 0.045 + Math.cos(t * 12.1) * 0.025;

    // Gentle luminous pulse on the winged stone emblem
    if (emblemRef.current) {
      if (prefersReducedMotion) {
        emblemRef.current.position.y = 3.22;
      } else {
        emblemRef.current.position.y = 3.22 + Math.sin(t * 1.1) * 0.045;
      }
    }

    if (emblemGoldMatRef.current) {
      emblemGoldMatRef.current.emissiveIntensity =
        (0.28 + clampedNight * 0.95) * modeGlowScale * reliefHealth;
    }

    if (inscriptionGlowMatRef.current) {
      inscriptionGlowMatRef.current.emissiveIntensity =
        (0.32 + clampedNight * 1.25) * modeGlowScale * reliefHealth;
    }

    if (torchFlameMatRef.current) {
      torchFlameMatRef.current.emissiveIntensity =
        (1.15 + clampedNight * 2.05) * modeGlowScale * flicker;
    }

    if (!prefersReducedMotion) {
      for (let i = 0; i < flameMeshRefs.current.length; i += 1) {
        const flame = flameMeshRefs.current[i];
        if (!flame) continue;
        const fPhase = i * 1.49;
        const sy = 0.92 + Math.sin(t * 8.4 + fPhase) * 0.14;
        const sxz = 0.95 + Math.cos(t * 7.1 + fPhase) * 0.07;
        flame.scale.set(sxz, sy, sxz);
      }
    }

    const mesh = dustMeshRef.current;
    if (mesh && !prefersReducedMotion) {
      for (let i = 0; i < dustCount; i += 1) {
        const seed = dustSeeds[i];
        const driftX = seed.baseX + Math.sin(t * seed.speed + seed.phase) * 0.55;
        const driftY =
          seed.baseY + Math.cos(t * (seed.speed * 0.7) + seed.phase * 1.2) * 0.5;
        const driftZ = seed.baseZ + Math.sin(t * (seed.speed * 0.5) + seed.phase) * 0.4;
        const pulse =
          seed.scale * (0.72 + Math.sin(t * 1.7 + seed.phase) * 0.28) * reliefHealth;

        _bistoonInstObj.position.set(driftX, driftY, driftZ);
        _bistoonInstObj.rotation.set(t * 0.45 + seed.phase, t * 0.62, 0);
        _bistoonInstObj.scale.setScalar(Math.max(0.04, pulse));
        _bistoonInstObj.updateMatrix();
        mesh.setMatrixAt(i, _bistoonInstObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = BISTOON_MODE_PRESETS[snapshot.inscriptionMode];

  const handleOpenDetails = () => {
    if (onSelectBistoon) {
      onSelectBistoon();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
    }
  };

  return (
    <group
      position={[worldX, foundationSample.floorLocalY, worldZ]}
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
      {/* سکوی سنگی پلکانی دامنه کوهستان بیستون */}
      <mesh
        geometry={sharedResources.lowerTerraceGeo}
        material={sharedResources.cliffRockDarkMat}
        position={[0, 0.36, 0.6]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.upperLedgeGeo}
        material={sharedResources.cliffLimestoneMat}
        position={[0, 0.96, -1.2]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.reliefFrameMat}
        position={[0, 0.34, 7.65]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.stairStepGeo}
        material={sharedResources.cliffLimestoneMat}
        position={[0, 0.62, 6.85]}
        receiveShadow
        castShadow
      />

      {/* توده صخره‌ای لایه‌لایه کوه بیستون */}
      <group>
        {CLIFF_LAYERS.map(([cx, cy, cz, sx, sy, sz, ry], idx) => (
          <mesh
            key={`bistoon_cliff_${idx}`}
            geometry={sharedResources.cliffBlockGeo}
            material={idx % 2 === 0 ? sharedResources.cliffRockDarkMat : sharedResources.cliffLimestoneMat}
            position={[cx, cy, cz]}
            rotation={[0, ry, 0]}
            scale={[sx, sy, sz]}
            castShadow
            receiveShadow
          />
        ))}
        {/* لایه‌های رسوبی افقی پشت صخره */}
        <mesh
          geometry={sharedResources.cliffStrataGeo}
          material={sharedResources.cliffLimestoneMat}
          position={[0, 2.3, -2.5]}
          receiveShadow
          castShadow
        />
        <mesh
          geometry={sharedResources.cliffStrataGeo}
          material={sharedResources.reliefFrameMat}
          position={[0, 9.6, -3.1]}
          scale={[0.88, 0.72, 0.9]}
          castShadow
        />
      </group>

      {/* قاب نقش‌برجسته و ۳ ستون خط میخی سه‌زبانه (پارسی باستان، ایلامی، بابلی) */}
      <group position={[0, 5.55, 0.15]}>
        <mesh
          geometry={sharedResources.reliefFrameOuterGeo}
          material={sharedResources.reliefFrameMat}
          position={[0, 0.35, -0.45]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.reliefBackingGeo}
          material={sharedResources.reliefRecessMat}
          position={[0, 0.35, -0.02]}
          receiveShadow
        />
        <mesh
          geometry={sharedResources.reliefLedgeGeo}
          material={sharedResources.turquoiseTrimMat}
          position={[0, -3.65, 0.18]}
          castShadow
        />
        <mesh
          geometry={sharedResources.reliefLedgeGeo}
          material={sharedResources.reliefFrameMat}
          position={[0, 4.32, -0.08]}
          castShadow
        />

        {/* پنل بالایی نقش‌برجسته هخامنشی */}
        <mesh
          geometry={sharedResources.reliefUpperPanelGeo}
          material={sharedResources.cliffLimestoneMat}
          position={[0, 2.25, 0.16]}
          receiveShadow
        />

        {/* پیکره‌های تراشیده نقش‌برجسته */}
        {RELIEF_FIGURES.map(([fx, fy, fScale, widthScale], idx) => (
          <group key={`bistoon_fig_${idx}`} position={[fx, 1.3 + fy * 0.15, 0.34]} scale={[widthScale, fScale, 1]}>
            <mesh
              geometry={sharedResources.figureBodyGeo}
              material={idx === 0 ? sharedResources.emblemGoldMat : sharedResources.reliefFrameMat}
              position={[0, 0.56, 0]}
              castShadow
            />
            <mesh
              geometry={sharedResources.figureHeadGeo}
              material={sharedResources.reliefFrameMat}
              position={[0, 1.28, 0]}
            />
            {idx === 0 && (
              <>
                <mesh
                  geometry={sharedResources.figureCrownGeo}
                  material={sharedResources.emblemGoldMat}
                  position={[0, 1.48, 0]}
                />
                <mesh
                  geometry={sharedResources.figureStaffGeo}
                  material={sharedResources.bronzeMat}
                  position={[0.38, 0.78, 0.08]}
                />
              </>
            )}
          </group>
        ))}

        {/* نشان بالدار سنگی (فروهر) بر فراز کتیبه */}
        <group ref={emblemRef} position={[0, 3.22, 0.42]}>
          <mesh
            geometry={sharedResources.emblemRingGeo}
            material={sharedResources.emblemGoldMat}
            castShadow
          />
          <mesh
            geometry={sharedResources.emblemCoreGeo}
            material={sharedResources.turquoiseTrimMat}
            position={[0, 0.38, 0]}
          />
          <mesh
            geometry={sharedResources.emblemCrownGeo}
            material={sharedResources.emblemGoldMat}
            position={[0, 0.86, 0]}
          />
          <mesh
            geometry={sharedResources.emblemTailGeo}
            material={sharedResources.emblemGoldMat}
            position={[0, -0.58, 0]}
          />
          {WING_FEATHER_OFFSETS.map((wx, idx) => (
            <React.Fragment key={`wing_pair_${idx}`}>
              <mesh
                geometry={sharedResources.emblemFeatherGeo}
                material={idx % 2 === 0 ? sharedResources.emblemGoldMat : sharedResources.turquoiseTrimMat}
                position={[-wx, 0.14 + idx * 0.04, 0]}
                rotation={[0, 0, -0.18 - idx * 0.06]}
                scale={[0.92, 1.0 - idx * 0.07, 1]}
              />
              <mesh
                geometry={sharedResources.emblemFeatherGeo}
                material={idx % 2 === 0 ? sharedResources.emblemGoldMat : sharedResources.turquoiseTrimMat}
                position={[wx, 0.14 + idx * 0.04, 0]}
                rotation={[0, 0, 0.18 + idx * 0.06]}
                scale={[0.92, 1.0 - idx * 0.07, 1]}
              />
            </React.Fragment>
          ))}
        </group>

        {/* سه ستون کتیبه سه‌زبانه (پارسی باستان، ایلامی، بابلی) */}
        {COLUMN_X_OFFSETS.map((colX, idx) => (
          <mesh
            key={`bistoon_col_${idx}`}
            geometry={sharedResources.reliefColumnBaseGeo}
            material={sharedResources.cliffRockDarkMat}
            position={[colX, -1.35, 0.24]}
            receiveShadow
          />
        ))}
        <mesh
          geometry={sharedResources.reliefDividerGeo}
          material={sharedResources.turquoiseTrimMat}
          position={[-1.52, -1.35, 0.34]}
        />
        <mesh
          geometry={sharedResources.reliefDividerGeo}
          material={sharedResources.turquoiseTrimMat}
          position={[1.52, -1.35, 0.34]}
        />

        {/* ۴۸ ردیف حکاکی خط میخی در سه ستون با InstancedMesh */}
        <instancedMesh
          ref={cuneiformMeshRef}
          args={[
            sharedResources.cuneiformBarGeo,
            sharedResources.inscriptionGlowMat,
            totalGlyphCount,
          ]}
          position={[0, -1.38, 0]}
          frustumCulled={false}
        />
      </group>

      {/* مشعل‌ها و آتشدان‌های تشریفاتی شبانه در پیشگاه صخره بیستون */}
      {TORCH_OFFSETS.map(([tx, tz], idx) => (
        <group key={`bistoon_torch_${idx}`} position={[tx, 0.72, tz]}>
          <mesh
            geometry={sharedResources.torchPillarGeo}
            material={sharedResources.cliffRockDarkMat}
            position={[0, 0.82, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={sharedResources.torchBowlGeo}
            material={sharedResources.bronzeMat}
            position={[0, 1.72, 0]}
            castShadow
          />
          <mesh
            ref={(el) => {
              flameMeshRefs.current[idx] = el;
            }}
            geometry={sharedResources.torchFlameGeo}
            material={sharedResources.torchFlameMat}
            position={[0, 2.28, 0]}
          />
        </group>
      ))}

      {/* ذرات طلایی و فیروزه‌ای تابنده پیرامون کتیبه بیستون با InstancedMesh */}
      <instancedMesh
        ref={dustMeshRef}
        args={[sharedResources.dustParticleGeo, sharedResources.dustParticleMat, dustCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 16.5, 0]} center>
        <div
          dir="rtl"
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            handleOpenDetails();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation();
              handleOpenDetails();
            }
          }}
          className={`pointer-events-auto select-none px-3.5 py-2.5 rounded-2xl shadow-2xl transition-all duration-200 cursor-pointer border ${
            hovered
              ? 'bg-cyan-950/95 border-amber-300 text-white scale-105 ring-2 ring-amber-400/50'
              : snapshot.needsReliefConservation
                ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                : 'bg-slate-950/92 border-cyan-500/50 text-slate-100 hover:border-amber-300'
          } min-w-[232px] max-w-[310px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-cyan-500/35 pb-1.5 mb-1.5">
            <span className="text-amber-200 font-bold text-xs truncate">
              📜 کتیبه بیستون
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">اعتبار دیپلماتیک:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.diplomaticStandingBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">تولید خرد:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              +{snapshot.wisdomBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">شتاب کشف قوانین:</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              +{snapshot.lawDiscoverySpeedBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {snapshot.needsReliefConservation && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به مرمت نقش‌برجسته (
                {snapshot.cliffWeatheringPercent.toLocaleString('fa-IR')}٪ فرسایش)
              </span>
            </div>
          )}

          {snapshot.hasAchaemenidHeritageSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              👑 میراث هخامنشی: تخت جمشید + بیستون
            </div>
          )}

          {snapshot.hasStoneAndLawSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-400/40 text-[10px] text-orange-200 font-medium truncate">
              ⚖️ سنگ و قانون: طاق کسری + بیستون
            </div>
          )}

          {snapshot.hasCuneiformKnowledgeSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] text-cyan-200 font-medium truncate">
              📚 خط میخی و دانش: چغازنبیل + بیستون
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت کتیبه بیستون و بایگانی سنگ)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
