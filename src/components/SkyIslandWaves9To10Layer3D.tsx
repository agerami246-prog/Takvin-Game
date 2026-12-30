/**
 * @file SkyIslandWaves9To10Layer3D.tsx
 * @description 3D Low-Poly rendering layer for Roadmap 4 — Waves 9 & 10 (Phases 41–50 / Global 171–180):
 * Golden-turquoise Seal of Completion crystalline halo & hybrid GLB anchor beacons.
 * Strictly 0 Draw Calls before build, +1 merged Draw Call when active, Zero-Allocation useFrame,
 * deterministic .dispose(), and full `ultra_cool` / `prefersReducedMotion` support.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { SKY_ISLAND_STATE_CHANGE_EVENT } from '../utils/skyIsland/skyIslandCoreEngine';
import { loadCityDrawCallBatcherState } from '../utils/skyIsland/cityDrawCallBatcher';
import { computeCityThermalLodProfile, loadCityThermalLodState } from '../utils/skyIsland/cityThermalLodBridge';
import { loadHybridGlbLoaderState } from '../utils/skyIsland/hybridGlbBuildingLoader';
import { loadCityFinalStressState } from '../utils/skyIsland/cityFinalStressCertification';

export interface SkyIslandWaves9To10Layer3DProps {
  saveId?: string | null;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  prefersReducedMotion?: boolean;
}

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

function buildCompletionHaloGeometry(includeCrownBeacons: boolean): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const ring = new THREE.TorusGeometry(13.8, 0.14, 6, 36);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 14.5, 0);
  parts.push(paintVertexColor(ring, '#fbbf24'));

  if (includeCrownBeacons) {
    for (let i = 0; i < 6; i += 1) {
      const ang = (i / 6) * Math.PI * 2;
      const prism = new THREE.OctahedronGeometry(0.45, 0);
      prism.translate(Math.cos(ang) * 13.8, 14.7, Math.sin(ang) * 13.8);
      parts.push(paintVertexColor(prism, i % 2 === 0 ? '#22d3ee' : '#fde68a'));
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

export const SkyIslandWaves9To10Layer3D: React.FC<SkyIslandWaves9To10Layer3DProps> = ({
  saveId,
  graphicsQuality,
  thermalPresetId,
  prefersReducedMotion = false,
}) => {
  const [rev, setRev] = useState(0);
  const haloRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    const onStateChange = () => setRev((r) => r + 1);
    if (typeof window !== 'undefined') {
      window.addEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, onStateChange);
      return () => window.removeEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, onStateChange);
    }
    return undefined;
  }, []);

  const { isActive, showBeacons, lodProfile } = useMemo(() => {
    void rev;
    const batcher = loadCityDrawCallBatcherState(saveId);
    const thermal = loadCityThermalLodState(saveId);
    const glb = loadHybridGlbLoaderState(saveId);
    const finalSeal = loadCityFinalStressState(saveId);
    const active =
      batcher.isConstructed || thermal.isConstructed || glb.isConstructed || finalSeal.isConstructed;
    const lod = computeCityThermalLodProfile(
      thermalPresetId,
      graphicsQuality,
      prefersReducedMotion,
      thermal.mode,
    );
    return {
      isActive: active,
      showBeacons: finalSeal.isConstructed || glb.isConstructed,
      lodProfile: lod,
    };
  }, [saveId, rev, thermalPresetId, graphicsQuality, prefersReducedMotion]);

  const haloGeometry = useMemo(() => {
    if (!isActive) return null;
    return buildCompletionHaloGeometry(showBeacons);
  }, [isActive, showBeacons]);

  useEffect(() => {
    return () => {
      haloGeometry?.dispose();
    };
  }, [haloGeometry]);

  useFrame(({ clock }) => {
    const mesh = haloRef.current;
    if (!mesh || prefersReducedMotion || lodProfile.lodTier === 'low') return;
    const t = clock.elapsedTime;
    mesh.rotation.y = t * 0.14;
    mesh.position.y = Math.sin(t * 0.9) * 0.22;
  });

  if (!isActive || !haloGeometry) return null;

  return (
    <group name="sky-island-waves-9-10-seal">
      <mesh ref={haloRef} geometry={haloGeometry} frustumCulled>
        <meshStandardMaterial
          vertexColors
          roughness={0.35}
          metalness={0.45}
          emissive="#fbbf24"
          emissiveIntensity={lodProfile.lodTier === 'low' ? 0.15 : 0.45}
        />
      </mesh>
    </group>
  );
};
