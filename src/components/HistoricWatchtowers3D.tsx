/**
 * @file HistoricWatchtowers3D.tsx
 * @description 3D Monument for Historic Watchtowers & Minarets (برج‌های دیده‌بانی و مناره)
 * (Roadmap 3, Phase 25 — Wave 4: Ancient Ritual & Culture, Milestone 105/200 / 52.5%).
 * Features:
 * - Grounded stepped stone courtyard terrace & low connecting rampart walls via sampleSlopedFoundation.
 * - Four corner Persian brick watchtowers / signal minarets batched via InstancedMesh
 *   (tapered cylindrical brick shafts, turquoise glazed ring collars, octagonal balcony decks,
 *   bronze signal braziers, glowing beacon flames, and crenellation merlons) to minimize Draw Calls.
 * - Central signal command minaret with a golden beacon finial and carved arched entrance portal.
 * - Warm night-lit beacon fires & courtyard sconces reacting to nightIntensity.
 * - Rising ember & signal sparks via InstancedMesh (scaled by graphicsQuality & Auto-Lite thermalPresetId).
 * - Interactive Persian WorldHtml badge showing urban security, early warning, conspiracy shield,
 *   masonry weathering alert, and all 3 active monument synergies.
 * - Strict Zero-Allocation useFrame loop, prefersReducedMotion support, and deterministic GPU dispose().
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import {
  HISTORIC_WATCHTOWERS_MODE_PRESETS,
  type HistoricWatchtowersSnapshot,
} from '../utils/iranShahrHistoricWatchtowersEngine';

export interface HistoricWatchtowers3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: HistoricWatchtowersSnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  onSelectWatchtowers?: () => void;
}

// Pre-allocated module-level helpers for strict Zero-Allocation in useFrame
const _watchInstObj = new THREE.Object3D();
const _watchInstColor = new THREE.Color();

const CORNER_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-8.2, -8.2],
  [8.2, -8.2],
  [-8.2, 8.2],
  [8.2, 8.2],
];

const CORNER_COUNT = CORNER_OFFSETS.length;
const MERLON_PER_TOWER = 8;
const TOTAL_MERLONS = CORNER_COUNT * MERLON_PER_TOWER;

export const HistoricWatchtowers3D: React.FC<HistoricWatchtowers3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  thermalPresetId = 'high_quality',
  onSelectWatchtowers,
}) => {
  void focusTargetRef;
  const [hovered, setHovered] = useState(false);

  const cornerPlinthsRef = useRef<THREE.InstancedMesh | null>(null);
  const cornerShaftsRef = useRef<THREE.InstancedMesh | null>(null);
  const cornerCollarsRef = useRef<THREE.InstancedMesh | null>(null);
  const cornerBalconiesRef = useRef<THREE.InstancedMesh | null>(null);
  const cornerBraziersRef = useRef<THREE.InstancedMesh | null>(null);
  const cornerFlamesRef = useRef<THREE.InstancedMesh | null>(null);
  const merlonsRef = useRef<THREE.InstancedMesh | null>(null);
  const sparksRef = useRef<THREE.InstancedMesh | null>(null);
  const centralFlameRef = useRef<THREE.Mesh | null>(null);
  const centralFinialRef = useRef<THREE.Mesh | null>(null);

  const flameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const turquoiseMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const goldMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const windowGlowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const isLowThermal = thermalPresetId === 'ultra_cool';
  const sparkCount = isLowThermal ? 10 : graphicsQuality === 'medium' ? 18 : 32;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 62, groundY, 12.2, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  const sharedResources = useMemo(() => {
    // Stepped square stone terrace & connecting low brick ramparts
    const lowerBaseGeo = new THREE.BoxGeometry(20.4, 0.72, 20.4);
    const innerCourtyardGeo = new THREE.BoxGeometry(14.8, 0.36, 14.8);
    const northSouthWallGeo = new THREE.BoxGeometry(14.2, 2.35, 1.15);
    const eastWestWallGeo = new THREE.BoxGeometry(1.15, 2.35, 14.2);
    const gateFrameGeo = new THREE.BoxGeometry(4.4, 4.1, 1.75);
    const gateArchGeo = new THREE.TorusGeometry(1.25, 0.24, 6, 12, Math.PI);

    // Central raised command minaret (مناره فرماندهی مرکزی)
    const centerPlinthGeo = new THREE.CylinderGeometry(3.2, 3.7, 1.25, 8);
    const centerShaftGeo = new THREE.CylinderGeometry(1.42, 2.25, 11.4, 12);
    const centerCollarGeo = new THREE.TorusGeometry(1.62, 0.22, 6, 16);
    const centerBalconyGeo = new THREE.CylinderGeometry(2.15, 1.7, 0.65, 8);
    const centerPavilionGeo = new THREE.CylinderGeometry(1.15, 1.25, 2.2, 8);
    const centerCapGeo = new THREE.ConeGeometry(1.38, 2.15, 8);
    const centerFinialGeo = new THREE.OctahedronGeometry(0.32, 0);
    const centerBrazierGeo = new THREE.CylinderGeometry(0.88, 0.56, 0.68, 8);
    const centerFlameGeo = new THREE.OctahedronGeometry(0.62, 0);

    // Instanced 4 corner brick watchtowers & signal beacons
    const towerPlinthGeo = new THREE.CylinderGeometry(2.1, 2.5, 1.1, 8);
    const towerShaftGeo = new THREE.CylinderGeometry(1.18, 1.78, 8.6, 10);
    const towerCollarGeo = new THREE.TorusGeometry(1.36, 0.18, 6, 12);
    const towerBalconyGeo = new THREE.CylinderGeometry(1.85, 1.45, 0.55, 8);
    const towerBrazierGeo = new THREE.CylinderGeometry(0.68, 0.44, 0.55, 8);
    const towerFlameGeo = new THREE.OctahedronGeometry(0.5, 0);
    const merlonGeo = new THREE.BoxGeometry(0.42, 0.62, 0.36);

    // Warm window slit & rising ember sparks
    const windowSlitGeo = new THREE.BoxGeometry(0.38, 1.2, 0.22);
    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);

    // Low-poly PBR materials with strong roughness/metalness contrast (>= 0.25)
    const stonePlinthMat = new THREE.MeshStandardMaterial({
      color: '#7c7264',
      roughness: 0.92,
      metalness: 0.05,
      flatShading: true,
    });
    const warmBrickMat = new THREE.MeshStandardMaterial({
      color: '#c48652',
      roughness: 0.85,
      metalness: 0.06,
      flatShading: true,
    });
    const darkBrickMat = new THREE.MeshStandardMaterial({
      color: '#8f5732',
      roughness: 0.83,
      metalness: 0.08,
      flatShading: true,
    });
    const turquoiseMat = new THREE.MeshStandardMaterial({
      color: '#0891b2',
      emissive: '#06b6d4',
      emissiveIntensity: 0.24,
      roughness: 0.24,
      metalness: 0.35,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#5c4938',
      roughness: 0.3,
      metalness: 0.84,
      flatShading: true,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.38,
      roughness: 0.18,
      metalness: 0.92,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f97316',
      emissiveIntensity: 1.45,
      roughness: 0.2,
      toneMapped: false,
    });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.28,
      toneMapped: false,
    });
    const sparkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fb923c',
      emissiveIntensity: 1.3,
      roughness: 0.2,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });

    return {
      lowerBaseGeo,
      innerCourtyardGeo,
      northSouthWallGeo,
      eastWestWallGeo,
      gateFrameGeo,
      gateArchGeo,
      centerPlinthGeo,
      centerShaftGeo,
      centerCollarGeo,
      centerBalconyGeo,
      centerPavilionGeo,
      centerCapGeo,
      centerFinialGeo,
      centerBrazierGeo,
      centerFlameGeo,
      towerPlinthGeo,
      towerShaftGeo,
      towerCollarGeo,
      towerBalconyGeo,
      towerBrazierGeo,
      towerFlameGeo,
      merlonGeo,
      windowSlitGeo,
      sparkGeo,
      stonePlinthMat,
      warmBrickMat,
      darkBrickMat,
      turquoiseMat,
      bronzeMat,
      goldMat,
      flameMat,
      windowGlowMat,
      sparkMat,
    };
  }, []);

  useEffect(() => {
    flameMatRef.current = sharedResources.flameMat;
    turquoiseMatRef.current = sharedResources.turquoiseMat;
    goldMatRef.current = sharedResources.goldMat;
    windowGlowMatRef.current = sharedResources.windowGlowMat;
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

  // Populate 4 corner brick watchtowers & 32 crenellation merlons via InstancedMesh
  useEffect(() => {
    const plinths = cornerPlinthsRef.current;
    const shafts = cornerShaftsRef.current;
    const collars = cornerCollarsRef.current;
    const balconies = cornerBalconiesRef.current;
    const braziers = cornerBraziersRef.current;
    const flames = cornerFlamesRef.current;
    const merlons = merlonsRef.current;

    if (plinths && shafts && collars && balconies && braziers && flames) {
      for (let i = 0; i < CORNER_COUNT; i += 1) {
        const [cx, cz] = CORNER_OFFSETS[i];

        _watchInstObj.position.set(cx, 1.25, cz);
        _watchInstObj.rotation.set(0, (i * Math.PI) / 4, 0);
        _watchInstObj.scale.setScalar(1);
        _watchInstObj.updateMatrix();
        plinths.setMatrixAt(i, _watchInstObj.matrix);

        _watchInstObj.position.set(cx, 6.05, cz);
        _watchInstObj.rotation.set(0, 0, 0);
        _watchInstObj.updateMatrix();
        shafts.setMatrixAt(i, _watchInstObj.matrix);

        _watchInstObj.position.set(cx, 9.25, cz);
        _watchInstObj.rotation.set(Math.PI / 2, 0, 0);
        _watchInstObj.updateMatrix();
        collars.setMatrixAt(i, _watchInstObj.matrix);

        _watchInstObj.position.set(cx, 10.45, cz);
        _watchInstObj.rotation.set(0, Math.PI / 8, 0);
        _watchInstObj.updateMatrix();
        balconies.setMatrixAt(i, _watchInstObj.matrix);

        _watchInstObj.position.set(cx, 11.0, cz);
        _watchInstObj.rotation.set(0, 0, 0);
        _watchInstObj.updateMatrix();
        braziers.setMatrixAt(i, _watchInstObj.matrix);

        _watchInstObj.position.set(cx, 11.72, cz);
        _watchInstObj.rotation.set(0, i * 0.6, 0);
        _watchInstObj.scale.set(1, 1.22, 1);
        _watchInstObj.updateMatrix();
        flames.setMatrixAt(i, _watchInstObj.matrix);
      }

      plinths.instanceMatrix.needsUpdate = true;
      shafts.instanceMatrix.needsUpdate = true;
      collars.instanceMatrix.needsUpdate = true;
      balconies.instanceMatrix.needsUpdate = true;
      braziers.instanceMatrix.needsUpdate = true;
      flames.instanceMatrix.needsUpdate = true;

      plinths.computeBoundingSphere();
      shafts.computeBoundingSphere();
      collars.computeBoundingSphere();
      balconies.computeBoundingSphere();
      braziers.computeBoundingSphere();
      flames.computeBoundingSphere();
    }

    if (merlons) {
      let idx = 0;
      for (let t = 0; t < CORNER_COUNT; t += 1) {
        const [cx, cz] = CORNER_OFFSETS[t];
        for (let m = 0; m < MERLON_PER_TOWER; m += 1) {
          const angle = (m * Math.PI * 2) / MERLON_PER_TOWER;
          _watchInstObj.position.set(
            cx + Math.cos(angle) * 1.66,
            10.95,
            cz + Math.sin(angle) * 1.66,
          );
          _watchInstObj.rotation.set(0, -angle, 0);
          _watchInstObj.scale.setScalar(1);
          _watchInstObj.updateMatrix();
          merlons.setMatrixAt(idx, _watchInstObj.matrix);
          idx += 1;
        }
      }
      merlons.instanceMatrix.needsUpdate = true;
      merlons.computeBoundingSphere();
    }
  }, []);

  // Deterministic rising ember & beacon sparks around the four towers and central minaret
  const sparkSeeds = useMemo(() => {
    const seeds: Array<{
      originX: number;
      originZ: number;
      baseY: number;
      radius: number;
      speed: number;
      phase: number;
      scale: number;
      isGold: boolean;
    }> = [];
    for (let i = 0; i < sparkCount; i += 1) {
      const targetTower = i % 5; // 0..3 = corner towers, 4 = central minaret
      const originX = targetTower < 4 ? CORNER_OFFSETS[targetTower][0] : 0;
      const originZ = targetTower < 4 ? CORNER_OFFSETS[targetTower][1] : 0;
      const baseY = targetTower < 4 ? 11.7 : 15.8;
      const frac = (((i + 1) * 0.6180339) % 1);
      seeds.push({
        originX,
        originZ,
        baseY,
        radius: 0.25 + frac * 1.15,
        speed: 0.45 + (((i * 23) % 100) / 100) * 0.65,
        phase: (i * 0.73) % (Math.PI * 2),
        scale: 0.52 + (((i * 17) % 100) / 100) * 0.6,
        isGold: i % 2 === 0,
      });
    }
    return seeds;
  }, [sparkCount]);

  useEffect(() => {
    const mesh = sparksRef.current;
    if (!mesh) return;
    for (let i = 0; i < sparkCount; i += 1) {
      const seed = sparkSeeds[i];
      _watchInstColor.set(seed.isGold ? '#fde047' : '#fb923c');
      mesh.setColorAt(i, _watchInstColor);
      if (prefersReducedMotion) {
        _watchInstObj.position.set(
          seed.originX + Math.cos(seed.phase) * seed.radius * 0.6,
          seed.baseY + 0.9,
          seed.originZ + Math.sin(seed.phase) * seed.radius * 0.6,
        );
        _watchInstObj.rotation.set(0, seed.phase, 0);
        _watchInstObj.scale.setScalar(seed.scale);
        _watchInstObj.updateMatrix();
        mesh.setMatrixAt(i, _watchInstObj.matrix);
      }
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (prefersReducedMotion) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [sparkCount, sparkSeeds, prefersReducedMotion]);

  const modeGlowScale =
    snapshot.watchMode === 'high_alert_signal_chain'
      ? 1.38
      : snapshot.watchMode === 'night_lantern_ward'
        ? 1.05
        : 1.0;
  const masonryHealth = Math.max(0.6, 1.0 - (snapshot.masonryWeatheringPercent / 100) * 0.4);

  // Strict Zero-Allocation useFrame loop
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const clampedNight = Math.max(
      0,
      Math.min(1, Number.isFinite(nightIntensity) ? nightIntensity : 0),
    );
    const flicker = prefersReducedMotion
      ? 1
      : 0.9 + Math.sin(t * 5.2) * 0.06 + Math.cos(t * 3.1) * 0.04;

    if (flameMatRef.current) {
      flameMatRef.current.emissiveIntensity =
        (1.05 + clampedNight * 1.55) * modeGlowScale * masonryHealth * flicker;
    }
    if (turquoiseMatRef.current) {
      turquoiseMatRef.current.emissiveIntensity =
        (0.18 + clampedNight * 0.52) * modeGlowScale * masonryHealth;
    }
    if (goldMatRef.current) {
      goldMatRef.current.emissiveIntensity =
        (0.32 + clampedNight * 0.9) * modeGlowScale * masonryHealth;
    }
    if (windowGlowMatRef.current) {
      windowGlowMatRef.current.emissiveIntensity =
        (0.42 + clampedNight * 1.35) * modeGlowScale * flicker;
    }

    if (centralFlameRef.current) {
      if (prefersReducedMotion) {
        centralFlameRef.current.scale.set(1, 1.35, 1);
      } else {
        centralFlameRef.current.rotation.y = t * 0.95;
        centralFlameRef.current.scale.set(
          0.95 + Math.sin(t * 4.2) * 0.08,
          1.25 + Math.cos(t * 5.6) * 0.14,
          0.95 + Math.sin(t * 4.2) * 0.08,
        );
      }
    }

    if (centralFinialRef.current) {
      if (prefersReducedMotion) {
        centralFinialRef.current.rotation.y = 0;
      } else {
        centralFinialRef.current.rotation.y = t * 0.55;
      }
    }

    const flames = cornerFlamesRef.current;
    if (flames && !prefersReducedMotion) {
      for (let i = 0; i < CORNER_COUNT; i += 1) {
        const [cx, cz] = CORNER_OFFSETS[i];
        const wave = Math.sin(t * 4.6 + i * 1.45);
        _watchInstObj.position.set(cx, 11.72 + wave * 0.08, cz);
        _watchInstObj.rotation.set(0, t * 0.8 + i * 0.6, 0);
        _watchInstObj.scale.set(
          0.9 + wave * 0.08,
          1.18 + Math.cos(t * 5.3 + i) * 0.16,
          0.9 + wave * 0.08,
        );
        _watchInstObj.updateMatrix();
        flames.setMatrixAt(i, _watchInstObj.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;
    }

    const sparks = sparksRef.current;
    if (sparks && !prefersReducedMotion) {
      for (let i = 0; i < sparkCount; i += 1) {
        const seed = sparkSeeds[i];
        const cycle = (t * seed.speed + seed.phase) % 2.6;
        const angle = seed.phase + t * 0.9;
        const spread = seed.radius * (0.4 + cycle * 0.45);
        _watchInstObj.position.set(
          seed.originX + Math.cos(angle) * spread,
          seed.baseY + cycle * 1.35,
          seed.originZ + Math.sin(angle) * spread,
        );
        _watchInstObj.rotation.set(t * 0.9 + seed.phase, t * 1.1, 0);
        _watchInstObj.scale.setScalar(Math.max(0.03, seed.scale * (1 - cycle / 2.8) * masonryHealth));
        _watchInstObj.updateMatrix();
        sparks.setMatrixAt(i, _watchInstObj.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
  });

  const activePreset = HISTORIC_WATCHTOWERS_MODE_PRESETS[snapshot.watchMode];

  const handleOpenDetails = () => {
    if (onSelectWatchtowers) {
      onSelectWatchtowers();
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
      {/* سکوی سنگی چهارگوش و صحن میانی */}
      <mesh
        geometry={sharedResources.lowerBaseGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 0.36, 0]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={sharedResources.innerCourtyardGeo}
        material={sharedResources.darkBrickMat}
        position={[0, 0.88, 0]}
        receiveShadow
      />

      {/* حصار آجری متصل‌کننده چهار برج دیده‌بانی */}
      <mesh
        geometry={sharedResources.northSouthWallGeo}
        material={sharedResources.warmBrickMat}
        position={[0, 1.9, -8.2]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.northSouthWallGeo}
        material={sharedResources.warmBrickMat}
        position={[0, 1.9, 8.2]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.eastWestWallGeo}
        material={sharedResources.warmBrickMat}
        position={[-8.2, 1.9, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.eastWestWallGeo}
        material={sharedResources.warmBrickMat}
        position={[8.2, 1.9, 0]}
        castShadow
        receiveShadow
      />

      {/* سردر ورودی جنوبی */}
      <group position={[0, 2.75, 8.7]}>
        <mesh
          geometry={sharedResources.gateFrameGeo}
          material={sharedResources.darkBrickMat}
          castShadow
        />
        <mesh
          geometry={sharedResources.gateArchGeo}
          material={sharedResources.turquoiseMat}
          position={[0, 0.8, 0.92]}
        />
      </group>

      {/* مناره دیده‌بانی و فرماندهی مرکزی */}
      <mesh
        geometry={sharedResources.centerPlinthGeo}
        material={sharedResources.stonePlinthMat}
        position={[0, 1.65, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.centerShaftGeo}
        material={sharedResources.warmBrickMat}
        position={[0, 7.95, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedResources.centerCollarGeo}
        material={sharedResources.turquoiseMat}
        position={[0, 12.1, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={sharedResources.centerBalconyGeo}
        material={sharedResources.darkBrickMat}
        position={[0, 13.75, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.centerPavilionGeo}
        material={sharedResources.warmBrickMat}
        position={[0, 15.1, 0]}
        castShadow
      />
      <mesh
        geometry={sharedResources.centerCapGeo}
        material={sharedResources.turquoiseMat}
        position={[0, 17.2, 0]}
        castShadow
      />
      <mesh
        ref={centralFinialRef}
        geometry={sharedResources.centerFinialGeo}
        material={sharedResources.goldMat}
        position={[0, 18.55, 0]}
      />
      <mesh
        geometry={sharedResources.windowSlitGeo}
        material={sharedResources.windowGlowMat}
        position={[0, 8.8, 1.85]}
      />
      <mesh
        geometry={sharedResources.windowSlitGeo}
        material={sharedResources.windowGlowMat}
        position={[0, 8.8, -1.85]}
      />
      <mesh
        geometry={sharedResources.windowSlitGeo}
        material={sharedResources.windowGlowMat}
        position={[1.85, 8.8, 0]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <mesh
        geometry={sharedResources.windowSlitGeo}
        material={sharedResources.windowGlowMat}
        position={[-1.85, 8.8, 0]}
        rotation={[0, Math.PI / 2, 0]}
      />

      {/* آتشدان برنزی و شعله پیام نوری در صحن شمالی مناره */}
      <mesh
        geometry={sharedResources.centerBrazierGeo}
        material={sharedResources.bronzeMat}
        position={[0, 14.3, 1.75]}
        castShadow
      />
      <mesh
        ref={centralFlameRef}
        geometry={sharedResources.centerFlameGeo}
        material={sharedResources.flameMat}
        position={[0, 15.15, 1.75]}
      />

      {/* چهار برج آجری مشعل‌دار دیده‌بانی در چهارگوشه شهر (InstancedMesh) */}
      <instancedMesh
        ref={cornerPlinthsRef}
        args={[sharedResources.towerPlinthGeo, sharedResources.stonePlinthMat, CORNER_COUNT]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={cornerShaftsRef}
        args={[sharedResources.towerShaftGeo, sharedResources.warmBrickMat, CORNER_COUNT]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={cornerCollarsRef}
        args={[sharedResources.towerCollarGeo, sharedResources.turquoiseMat, CORNER_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={cornerBalconiesRef}
        args={[sharedResources.towerBalconyGeo, sharedResources.darkBrickMat, CORNER_COUNT]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={cornerBraziersRef}
        args={[sharedResources.towerBrazierGeo, sharedResources.bronzeMat, CORNER_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={cornerFlamesRef}
        args={[sharedResources.towerFlameGeo, sharedResources.flameMat, CORNER_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={merlonsRef}
        args={[sharedResources.merlonGeo, sharedResources.warmBrickMat, TOTAL_MERLONS]}
        frustumCulled={false}
      />

      {/* جرقه و اخگرهای پیام نوری بالای برج‌ها با InstancedMesh */}
      <instancedMesh
        ref={sparksRef}
        args={[sharedResources.sparkGeo, sharedResources.sparkMat, sparkCount]}
        frustumCulled={false}
      />

      {/* برچسب تعاملی فارسی */}
      <WorldHtml position={[0, 20.6, 0]} center>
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
              ? 'bg-amber-950/95 border-orange-300 text-white scale-105 ring-2 ring-amber-400/50'
              : snapshot.needsMasonryRestoration
                ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                : 'bg-slate-950/92 border-amber-400/55 text-slate-100 hover:border-orange-300'
          } min-w-[238px] max-w-[318px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/35 pb-1.5 mb-1.5">
            <span className="text-amber-200 font-bold text-xs truncate">
              🗼 برج‌های دیده‌بانی و مناره
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-200 font-medium shrink-0">
              {activePreset.titleFa}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">امنیت شهری:</span>
            <span className="font-bold text-amber-300 tabular-nums">
              +{snapshot.urbanSecurityBonusPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">هشدار زودهنگام:</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              -{snapshot.earlyWarningBonusPercent.toLocaleString('fa-IR')}٪ خسارت
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs py-0.5">
            <span className="text-slate-300">خنثی‌سازی توطئه:</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              -{snapshot.conspiracyNeutralizationPercent.toLocaleString('fa-IR')}٪
            </span>
          </div>

          {snapshot.needsMasonryRestoration && (
            <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/60 text-[10px] text-rose-200 font-medium flex items-center gap-1">
              <span>⚠️</span>
              <span>
                نیاز به مرمت آجرکاری و مشعل‌ها (
                {snapshot.masonryWeatheringPercent.toLocaleString('fa-IR')}٪ فرسایش)
              </span>
            </div>
          )}

          {snapshot.hasDomeMinaretHorizonSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] text-cyan-200 font-medium truncate">
              🏛️ افق مناره‌ها و گنبد: سلطانیه + برج‌های دیده‌بانی
            </div>
          )}

          {snapshot.hasCitadelWatchtowerRingSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 font-medium truncate">
              🛡️ دژ و برج‌های نگهبانی: ارگ بم + برج‌های دیده‌بانی
            </div>
          )}

          {snapshot.hasEagleCounterespionageSynergy && (
            <div className="mt-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/40 text-[10px] text-indigo-200 font-medium truncate">
              🦅 چشم عقاب و ضدجاسوسی: الموت + برج‌های دیده‌بانی
            </div>
          )}

          <div className="mt-1 text-[9px] text-slate-400 text-center">
            (کلیک برای مدیریت شبکه دیده‌بانی و امنیت شهری)
          </div>
        </div>
      </WorldHtml>
    </group>
  );
};
