/**
 * @file SkyIslandWaves7To8Layer3D.tsx
 * @description 3D Low-Poly rendering layer for Roadmap 4 — Waves 7 & 8 (Phases 31–40 / Global 161–170):
 * Instanced stylized trees & Persian cypresses (`cityFoliageInstancer`), canal hedges & flowerbeds
 * (`hedgesAndFlowerbeds`), urban festival decor (`cityDecorPropsPack`), green snap highlights
 * (`decorSnapPlacement`), 4-season palette engine (`citySeasonPaletteEngine`), dusk lantern glow
 * (`cityDuskGlowSystem`), Zero-Allocation circling sky-birds (`cityAmbientLifeEngine`),
 * golden upgrade VFX pillar (`buildingUpgradeVfx`), and beauty visual sync (`cityBeautyVisualSync`).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { SKY_ISLAND_STATE_CHANGE_EVENT } from '../utils/skyIsland/skyIslandCoreEngine';
import {
  computeCityFoliageInstances,
  createFoliageSwayBuffer,
  fillFoliageSwayInto,
  getCityFoliageCountForQuality,
  loadCityFoliageState,
} from '../utils/skyIsland/cityFoliageInstancer';
import {
  computeFlowerbedStrips,
  loadHedgesFlowerbedsState,
} from '../utils/skyIsland/hedgesAndFlowerbeds';
import {
  computeCityDecorPlacements,
  loadCityDecorPropsState,
} from '../utils/skyIsland/cityDecorPropsPack';
import { loadCosmeticGuardState } from '../utils/skyIsland/cosmeticStateGuard';
import {
  computeDecorSnapAnchors,
  loadDecorSnapState,
} from '../utils/skyIsland/decorSnapPlacement';
import {
  blendHexIntoRgbBuffer,
  createSeasonRgbBuffer,
  getCitySeasonPalette,
  loadCitySeasonPaletteState,
  resolveSeasonForMode,
} from '../utils/skyIsland/citySeasonPaletteEngine';
import {
  computeDuskGlowProfile,
  loadCityDuskGlowState,
} from '../utils/skyIsland/cityDuskGlowSystem';
import {
  createAmbientBirdBuffer,
  fillAmbientBirdOrbitInto,
  getAmbientBirdCountForQuality,
  loadCityAmbientLifeState,
} from '../utils/skyIsland/cityAmbientLifeEngine';
import {
  createUpgradeVfxBuffer,
  fillUpgradeVfxInto,
  loadBuildingUpgradeVfxState,
} from '../utils/skyIsland/buildingUpgradeVfx';
import {
  computeBeautyVisualSyncProfile,
  loadCityBeautySyncState,
} from '../utils/skyIsland/cityBeautyVisualSync';

export interface SkyIslandWaves7To8Layer3DProps {
  saveId?: string | null;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  prefersReducedMotion?: boolean;
}

// Pre-allocated Zero-Allocation scratch buffers (never allocated inside useFrame)
const _dummyObj = new THREE.Object3D();
const _swayBuf = createFoliageSwayBuffer();
const _birdBuf = createAmbientBirdBuffer();
const _vfxBuf = createUpgradeVfxBuffer();
const _seasonRgbBuf = createSeasonRgbBuffer();

function paintVertexColor(geom: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom.clone();
  if (geom.index) geom.dispose();
  const count = nonIndexed.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

export const SkyIslandWaves7To8Layer3D: React.FC<SkyIslandWaves7To8Layer3DProps> = ({
  saveId,
  graphicsQuality,
  thermalPresetId,
  prefersReducedMotion = false,
}) => {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const onStateChange = () => setRevision((r) => r + 1);
    if (typeof window !== 'undefined') {
      window.addEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, onStateChange);
      return () => window.removeEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, onStateChange);
    }
    return undefined;
  }, []);

  const states = useMemo(
    () => ({
      foliage: loadCityFoliageState(saveId),
      hedges: loadHedgesFlowerbedsState(saveId),
      decorProps: loadCityDecorPropsState(saveId),
      cosmeticGuard: loadCosmeticGuardState(saveId),
      decorSnap: loadDecorSnapState(saveId),
      seasonPalette: loadCitySeasonPaletteState(saveId),
      duskGlow: loadCityDuskGlowState(saveId),
      ambientLife: loadCityAmbientLifeState(saveId),
      upgradeVfx: loadBuildingUpgradeVfxState(saveId),
      beautySync: loadCityBeautySyncState(saveId),
    }),
    [saveId, revision],
  );

  const beautyProfile = useMemo(() => {
    const builtCosmetics = [
      states.foliage.isConstructed,
      states.hedges.isConstructed,
      states.decorProps.isConstructed,
      states.decorSnap.isConstructed,
    ].filter(Boolean).length;
    return computeBeautyVisualSyncProfile(
      states.beautySync.integrityPercent,
      builtCosmetics,
      states.beautySync.mode,
    );
  }, [states]);

  const foliageCount = useMemo(
    () =>
      states.foliage.isConstructed
        ? getCityFoliageCountForQuality(graphicsQuality, thermalPresetId)
        : 0,
    [states.foliage.isConstructed, graphicsQuality, thermalPresetId],
  );

  const foliageInstances = useMemo(
    () => computeCityFoliageInstances(foliageCount),
    [foliageCount],
  );

  const birdCount = useMemo(
    () =>
      states.ambientLife.isConstructed
        ? getAmbientBirdCountForQuality(graphicsQuality, thermalPresetId, prefersReducedMotion)
        : 0,
    [states.ambientLife.isConstructed, graphicsQuality, thermalPresetId, prefersReducedMotion],
  );

  // Merged static geometry for Wave 7 hedges, flowerbeds, decor props, and snap anchors
  const wave7StaticGeom = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];

    if (states.hedges.isConstructed) {
      const strips = computeFlowerbedStrips();
      for (const s of strips) {
        const hedge = new THREE.BoxGeometry(s.length, 0.14, 0.16);
        hedge.rotateY(s.rotY);
        hedge.translate(s.x, s.y + 0.07, s.z);
        parts.push(paintVertexColor(hedge, '#15803d'));

        const flower = new THREE.BoxGeometry(s.length * 0.85, 0.06, 0.12);
        flower.rotateY(s.rotY);
        flower.translate(s.x, s.y + 0.16, s.z);
        parts.push(paintVertexColor(flower, s.flowerHex));
      }
    }

    if (states.decorProps.isConstructed) {
      const props = computeCityDecorPlacements();
      for (const p of props) {
        if (p.kind === 'obelisk') {
          const base = new THREE.BoxGeometry(0.24, 0.14, 0.24);
          base.translate(p.x, p.y + 0.07, p.z);
          parts.push(paintVertexColor(base, '#cbd5e1'));
          const spire = new THREE.ConeGeometry(0.11, 0.62, 4);
          spire.translate(p.x, p.y + 0.45, p.z);
          parts.push(paintVertexColor(spire, p.accentHex));
        } else if (p.kind === 'fountain') {
          const basin = new THREE.CylinderGeometry(0.24, 0.28, 0.14, 8);
          basin.translate(p.x, p.y + 0.07, p.z);
          parts.push(paintVertexColor(basin, '#e2e8f0'));
          const water = new THREE.CylinderGeometry(0.19, 0.19, 0.04, 8);
          water.translate(p.x, p.y + 0.15, p.z);
          parts.push(paintVertexColor(water, p.accentHex));
        } else {
          const pole = new THREE.CylinderGeometry(0.02, 0.02, 0.52, 5);
          pole.translate(p.x, p.y + 0.26, p.z);
          parts.push(paintVertexColor(pole, '#94a3b8'));
          const flag = new THREE.BoxGeometry(0.18, 0.12, 0.02);
          flag.translate(p.x + 0.09, p.y + 0.44, p.z);
          parts.push(paintVertexColor(flag, p.accentHex));
        }
      }
    }

    if (states.decorSnap.isConstructed) {
      const anchors = computeDecorSnapAnchors();
      for (const a of anchors) {
        const ring = new THREE.RingGeometry(0.1, 0.15, 12);
        ring.rotateX(-Math.PI / 2);
        ring.translate(a.x, a.y + 0.01, a.z);
        parts.push(paintVertexColor(ring, a.highlightHex));
      }
    }

    return safeMerge(parts);
  }, [states.hedges.isConstructed, states.decorProps.isConstructed, states.decorSnap.isConstructed]);

  // Shared geometries for InstancedMesh (1 draw call for foliage, 1 for birds)
  const foliageGeom = useMemo(() => {
    if (foliageCount === 0) return null;
    const trunk = new THREE.CylinderGeometry(0.035, 0.045, 0.22, 5);
    trunk.translate(0, 0.11, 0);
    const canopy = new THREE.ConeGeometry(0.15, 0.46, 6);
    canopy.translate(0, 0.42, 0);
    return safeMerge([paintVertexColor(trunk, '#78350f'), paintVertexColor(canopy, '#22c55e')]);
  }, [foliageCount]);

  const birdGeom = useMemo(() => {
    if (birdCount === 0) return null;
    const wing = new THREE.BoxGeometry(0.18, 0.02, 0.06);
    return paintVertexColor(wing, '#f8fafc');
  }, [birdCount]);

  // Dusk lantern ring geometry (1 draw call when active)
  const duskLampGeom = useMemo(() => {
    if (!states.duskGlow.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const orb = new THREE.OctahedronGeometry(0.055, 0);
      orb.translate(Math.cos(angle) * 2.35, 0.48, Math.sin(angle) * 2.35);
      parts.push(orb);
    }
    return safeMerge(parts);
  }, [states.duskGlow.isConstructed]);

  useEffect(() => {
    return () => {
      wave7StaticGeom?.dispose();
    };
  }, [wave7StaticGeom]);

  useEffect(() => {
    return () => {
      foliageGeom?.dispose();
    };
  }, [foliageGeom]);

  useEffect(() => {
    return () => {
      birdGeom?.dispose();
    };
  }, [birdGeom]);

  useEffect(() => {
    return () => {
      duskLampGeom?.dispose();
    };
  }, [duskLampGeom]);

  const foliageMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const foliageMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const birdMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const vfxPillarRef = useRef<THREE.Mesh | null>(null);
  const vfxMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const duskProfile = useMemo(
    () => computeDuskGlowProfile(19.5, states.duskGlow.mode, thermalPresetId),
    [states.duskGlow.mode, thermalPresetId],
  );

  // Initialize static foliage transforms once
  useEffect(() => {
    const mesh = foliageMeshRef.current;
    if (!mesh || foliageInstances.length === 0) return;
    const lushScale = states.beautySync.isConstructed ? beautyProfile.lushnessFactor : 1;
    for (let i = 0; i < foliageInstances.length; i += 1) {
      const inst = foliageInstances[i];
      _dummyObj.position.set(inst.x, inst.y, inst.z);
      _dummyObj.rotation.set(0, inst.phaseOffset, 0);
      const s = inst.scale * lushScale;
      _dummyObj.scale.set(s, inst.kind === 'cypress' ? s * 1.25 : s, s);
      _dummyObj.updateMatrix();
      mesh.setMatrixAt(i, _dummyObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [foliageInstances, states.beautySync.isConstructed, beautyProfile.lushnessFactor]);

  useFrame((state) => {
    const elapsed = state.clock.elapsedTime;

    // 1. Seasonal color modulation (Zero-Allocation RGB buffer)
    if (states.seasonPalette.isConstructed && foliageMatRef.current) {
      const season = resolveSeasonForMode(states.seasonPalette.mode, elapsed);
      const pal = getCitySeasonPalette(season);
      blendHexIntoRgbBuffer(_seasonRgbBuf, '#ffffff', pal.foliageHex, 0.35);
      foliageMatRef.current.color.setRGB(_seasonRgbBuf.r, _seasonRgbBuf.g, _seasonRgbBuf.b);
    }

    // 2. Gentle foliage breeze sway (Zero-Allocation)
    if (
      foliageMeshRef.current &&
      foliageInstances.length > 0 &&
      !prefersReducedMotion &&
      thermalPresetId !== 'ultra_cool'
    ) {
      const lushScale = states.beautySync.isConstructed ? beautyProfile.lushnessFactor : 1;
      for (let i = 0; i < foliageInstances.length; i += 1) {
        const inst = foliageInstances[i];
        fillFoliageSwayInto(_swayBuf, elapsed, inst.phaseOffset, prefersReducedMotion, thermalPresetId);
        _dummyObj.position.set(inst.x, inst.y, inst.z);
        _dummyObj.rotation.set(_swayBuf.tiltX, inst.phaseOffset, _swayBuf.tiltZ);
        const s = inst.scale * lushScale;
        _dummyObj.scale.set(s, (inst.kind === 'cypress' ? s * 1.25 : s) * _swayBuf.scaleY, s);
        _dummyObj.updateMatrix();
        foliageMeshRef.current.setMatrixAt(i, _dummyObj.matrix);
      }
      foliageMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. Ambient sky-birds orbit (Zero-Allocation)
    if (birdMeshRef.current && birdCount > 0) {
      for (let i = 0; i < birdCount; i += 1) {
        fillAmbientBirdOrbitInto(_birdBuf, i, elapsed, prefersReducedMotion);
        _dummyObj.position.set(_birdBuf.x, _birdBuf.y, _birdBuf.z);
        _dummyObj.rotation.set(0, _birdBuf.yaw, _birdBuf.wingFlap);
        _dummyObj.scale.set(1, 1, 1);
        _dummyObj.updateMatrix();
        birdMeshRef.current.setMatrixAt(i, _dummyObj.matrix);
      }
      birdMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. Ceremonial upgrade VFX pulse pillar (Zero-Allocation)
    if (states.upgradeVfx.isConstructed && vfxPillarRef.current && vfxMatRef.current) {
      const cycleProgress = (elapsed % 8) / 8;
      fillUpgradeVfxInto(_vfxBuf, cycleProgress, prefersReducedMotion);
      vfxPillarRef.current.scale.set(1, _vfxBuf.pillarHeight, 1);
      vfxMatRef.current.opacity = _vfxBuf.pillarOpacity * 0.35;
    }
  });

  const hasAnyBuilt =
    states.foliage.isConstructed ||
    states.hedges.isConstructed ||
    states.decorProps.isConstructed ||
    states.decorSnap.isConstructed ||
    states.duskGlow.isConstructed ||
    states.ambientLife.isConstructed ||
    states.upgradeVfx.isConstructed;

  if (!hasAnyBuilt) return null;

  return (
    <group name="sky-island-waves-7-8-layer">
      {wave7StaticGeom && (
        <mesh geometry={wave7StaticGeom} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.78} metalness={0.08} />
        </mesh>
      )}

      {foliageGeom && foliageCount > 0 && (
        <instancedMesh
          ref={foliageMeshRef}
          args={[foliageGeom, undefined, foliageCount]}
          castShadow={graphicsQuality !== 'medium' && thermalPresetId !== 'ultra_cool'}
        >
          <meshStandardMaterial ref={foliageMatRef} vertexColors roughness={0.82} metalness={0.04} />
        </instancedMesh>
      )}

      {duskLampGeom && (
        <mesh geometry={duskLampGeom}>
          <meshStandardMaterial
            color={duskProfile.glowHex}
            emissive={duskProfile.glowHex}
            emissiveIntensity={duskProfile.lampEmissiveIntensity}
            roughness={0.35}
          />
        </mesh>
      )}

      {birdGeom && birdCount > 0 && (
        <instancedMesh ref={birdMeshRef} args={[birdGeom, undefined, birdCount]}>
          <meshStandardMaterial vertexColors roughness={0.6} />
        </instancedMesh>
      )}

      {states.upgradeVfx.isConstructed && (
        <mesh ref={vfxPillarRef} position={[0, 0.85, 0]} renderOrder={11}>
          <cylinderGeometry args={[0.22, 0.34, 1, 12, 1, true]} />
          <meshBasicMaterial
            ref={vfxMatRef}
            color={states.upgradeVfx.mode === 'azure_surge' ? '#38bdf8' : '#fbbf24'}
            transparent
            opacity={0.18}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
};

export default SkyIslandWaves7To8Layer3D;
