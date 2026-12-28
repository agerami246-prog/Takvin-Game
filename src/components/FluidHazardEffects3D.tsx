import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MAX_FLUID_MAGMA_BASALT_INSTANCES,
  MAX_FLUID_STEAM_INSTANCES,
  resolveFluidHazardVisualBudget,
  writeFluidMagmaAndBasaltInstances,
  writeFluidSteamInstances,
  type FluidHazardHeightfieldState,
} from '../utils/fluidHazardHeightfieldEngine';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';

export interface FluidHazardEffects3DProps {
  readonly fluidStateRef: React.MutableRefObject<FluidHazardHeightfieldState>;
  readonly renderTerrainHeights?: Float32Array | null;
  readonly thermalPresetId?: ThermalPresetId;
  readonly graphicsQuality?: GraphicsQuality;
  readonly prefersReducedMotion?: boolean;
  readonly visible?: boolean;
}

/**
 * Renders distinct glowing magma flows, freshly cooled dark basalt rock,
 * and short-lived rising steam puffs using AT MOST 2 InstancedMesh Draw Calls.
 *
 * Strictly Zero-Allocation in useFrame, honors Auto-Lite / deviceTierEngine budgets
 * and prefersReducedMotion, and deterministically disposes all GPU resources on unmount.
 */
export const FluidHazardEffects3D: React.FC<FluidHazardEffects3DProps> = ({
  fluidStateRef,
  renderTerrainHeights = null,
  thermalPresetId = 'balanced',
  graphicsQuality = 'high',
  prefersReducedMotion = false,
  visible = true,
}) => {
  const magmaBasaltMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const steamMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevMagmaBasaltCountRef = useRef<number>(-1);
  const prevSteamCountRef = useRef<number>(-1);
  const renderHeightsRef = useRef<Float32Array | null>(renderTerrainHeights);
  renderHeightsRef.current = renderTerrainHeights;

  const budget = useMemo(
    () => resolveFluidHazardVisualBudget(thermalPresetId, graphicsQuality, prefersReducedMotion),
    [graphicsQuality, prefersReducedMotion, thermalPresetId],
  );

  // Pre-allocate lightweight Low-Poly geometries, materials, and per-instance color buffer once
  const resources = useMemo(() => {
    const chunkGeo = new THREE.DodecahedronGeometry(0.56, 0);
    // Subtle vertical vertex shade so dark basalt and glowing magma read faceted even with lightweight material
    const pos = chunkGeo.attributes.position as THREE.BufferAttribute;
    const vertColors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const shade = Math.max(0.68, Math.min(1.12, 0.9 + y * 0.42));
      vertColors[i * 3 + 0] = shade;
      vertColors[i * 3 + 1] = shade;
      vertColors[i * 3 + 2] = shade;
    }
    chunkGeo.setAttribute('color', new THREE.BufferAttribute(vertColors, 3));

    const chunkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: true,
      fog: true,
    });

    const steamGeo = new THREE.IcosahedronGeometry(0.42, 0);
    const steamMat = new THREE.MeshBasicMaterial({
      color: '#edf6f9',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      fog: true,
    });

    const instanceColorAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_FLUID_MAGMA_BASALT_INSTANCES * 3),
      3,
    );
    instanceColorAttr.setUsage(THREE.DynamicDrawUsage);

    return {
      chunkGeo,
      chunkMat,
      steamGeo,
      steamMat,
      instanceColorAttr,
    };
  }, []);

  // Attach pre-allocated instanceColor buffer once on mount
  useEffect(() => {
    const mesh = magmaBasaltMeshRef.current;
    if (mesh) {
      mesh.instanceColor = resources.instanceColorAttr;
      mesh.count = 0;
      mesh.visible = false;
    }
    const steam = steamMeshRef.current;
    if (steam) {
      steam.count = 0;
      steam.visible = false;
    }
  }, [resources]);

  // Deterministic disposal of all WebGL geometries & materials on unmount
  useEffect(() => {
    return () => {
      resources.chunkGeo.dispose();
      resources.chunkMat.dispose();
      resources.steamGeo.dispose();
      resources.steamMat.dispose();
    };
  }, [resources]);

  useFrame(({ clock }) => {
    const state = fluidStateRef.current;
    const magmaBasaltMesh = magmaBasaltMeshRef.current;
    const steamMesh = steamMeshRef.current;

    if (!visible || !budget.enabled || !state) {
      if (magmaBasaltMesh && prevMagmaBasaltCountRef.current !== 0) {
        magmaBasaltMesh.count = 0;
        magmaBasaltMesh.visible = false;
        prevMagmaBasaltCountRef.current = 0;
      }
      if (steamMesh && prevSteamCountRef.current !== 0) {
        steamMesh.count = 0;
        steamMesh.visible = false;
        prevSteamCountRef.current = 0;
      }
      return;
    }

    const elapsed = clock.elapsedTime;
    const heights = renderHeightsRef.current;

    // Draw Call 1: Cooled Basalt Rock + Active Glowing Magma Flows
    if (magmaBasaltMesh) {
      const nextCount =
        state.hasActiveMagma || state.hasActiveBasalt
          ? writeFluidMagmaAndBasaltInstances(
              state,
              magmaBasaltMesh.instanceMatrix.array as Float32Array,
              resources.instanceColorAttr.array as Float32Array,
              budget.maxMagmaBasaltInstances,
              elapsed,
              prefersReducedMotion,
              heights,
            )
          : 0;

      magmaBasaltMesh.count = nextCount;
      magmaBasaltMesh.visible = nextCount > 0;
      if (nextCount > 0 || prevMagmaBasaltCountRef.current > 0) {
        magmaBasaltMesh.instanceMatrix.needsUpdate = true;
        resources.instanceColorAttr.needsUpdate = true;
        prevMagmaBasaltCountRef.current = nextCount;
      }
    }

    // Draw Call 2: Short-lived Steam Puffs at Water-Magma Contact Points
    if (steamMesh) {
      const nextSteam =
        state.steamActiveCount > 0
          ? writeFluidSteamInstances(
              state,
              steamMesh.instanceMatrix.array as Float32Array,
              budget.maxSteamInstances,
              elapsed,
              prefersReducedMotion,
              heights,
            )
          : 0;

      steamMesh.count = nextSteam;
      steamMesh.visible = nextSteam > 0;
      if (nextSteam > 0 || prevSteamCountRef.current > 0) {
        steamMesh.instanceMatrix.needsUpdate = true;
        prevSteamCountRef.current = nextSteam;
      }
    }
  });

  return (
    <group name="fluid_hazard_effects_3d">
      <instancedMesh
        ref={magmaBasaltMeshRef}
        args={[resources.chunkGeo, resources.chunkMat, MAX_FLUID_MAGMA_BASALT_INSTANCES]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={steamMeshRef}
        args={[resources.steamGeo, resources.steamMat, MAX_FLUID_STEAM_INSTANCES]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
        renderOrder={6}
      />
    </group>
  );
};

export default FluidHazardEffects3D;
