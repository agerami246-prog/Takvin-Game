import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import { gridToWorldCoords } from '../utils/livingTerrainMeshEngine';
import {
  LivingSpring,
  LivingSpringPlacementResult,
  LivingSpringPlacementState,
  plantLivingSpring,
} from '../utils/livingSpringPlacementEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import { WaterfallImpactParticles3D } from './WaterfallImpactParticles3D';
import { WaterfallRibbonInstanced3D } from './WaterfallRibbonInstanced3D';
import { LivingWaterSurface3D } from './LivingWaterSurface3D';
import { LivingSoilMoistureFlora3D } from './LivingSoilMoistureFlora3D';
import { LivingForestGrove3D } from './LivingForestGrove3D';
import { LivingBiomeFauna3D } from './LivingBiomeFauna3D';
import type { LivingWaterSurfaceState } from '../utils/livingWaterSurfaceEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import type { LivingForestGroveState } from '../utils/livingForestGroveEngine';
import type { LivingBiomeFaunaState } from '../utils/livingBiomeFaunaEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import {
  evaluateSpringPopInScale,
  triggerTouchGameFeel,
  type TouchImpactKind,
} from '../utils/gameFeelEngine';

const SPRING_STONE_COUNT = 12;
const SPRING_RING_RADIUS = 0.72;

export interface GlowingSpringPlacementTool3DProps {
  grid: LivingTerrainGrid;
  flow: LivingWaterFlowState;
  surface: LivingWaterSurfaceState;
  moisture?: LivingSoilMoistureState;
  forest?: LivingForestGroveState;
  fauna?: LivingBiomeFaunaState;
  atmosphere?: LivingAtmosphereState;
  maxWaterfallSpouts?: number;
  minWaterfallSpoutSpacingCells?: number;
  waterfallRibbonWidthScale?: number;
  floraWaterLevel?: number;
  placementState: LivingSpringPlacementState;
  enabled: boolean;
  onPlacement?: (result: LivingSpringPlacementResult) => void;
  onSpawnFeedback?: (x: number, y: number, z: number, kind: TouchImpactKind) => void;
  prefersReducedMotion?: boolean;
  enableShadows?: boolean;
}

interface SharedSpringResources {
  readonly stoneGeometry: THREE.DodecahedronGeometry;
  readonly stoneMaterial: THREE.MeshStandardMaterial;
  readonly glowGeometry: THREE.SphereGeometry;
  readonly glowMaterial: THREE.MeshBasicMaterial;
}

interface GlowingSpringVisualProps {
  grid: LivingTerrainGrid;
  spring: LivingSpring;
  resources: SharedSpringResources;
  enableShadows: boolean;
  prefersReducedMotion: boolean;
}

const GlowingSpringVisual: React.FC<GlowingSpringVisualProps> = ({
  grid,
  spring,
  resources,
  enableShadows,
  prefersReducedMotion,
}) => {
  const groupRef = useRef<THREE.Group | null>(null);
  const lightRef = useRef<THREE.PointLight | null>(null);
  const stonesRef = useRef<THREE.InstancedMesh | null>(null);
  const createdAtRef = useRef<number | null>(null);

  const gridIndex = spring.z * grid.width + spring.x;
  const terrainY = Number.isFinite(grid.heights[gridIndex]) ? grid.heights[gridIndex] : 0;
  const world = gridToWorldCoords(grid, spring.x, spring.z);

  useEffect(() => {
    const stones = stonesRef.current;
    if (!stones) return;
    const transform = new THREE.Object3D();
    for (let index = 0; index < SPRING_STONE_COUNT; index += 1) {
      const angle = (index / SPRING_STONE_COUNT) * Math.PI * 2;
      const scale = 0.72 + (index % 3) * 0.12;
      transform.position.set(
        Math.cos(angle) * SPRING_RING_RADIUS,
        0.12 + (index % 2) * 0.035,
        Math.sin(angle) * SPRING_RING_RADIUS,
      );
      transform.rotation.set(0.12 * (index % 3), angle, 0.08 * (index % 2));
      transform.scale.set(scale, scale * (0.72 + (index % 2) * 0.12), scale);
      transform.updateMatrix();
      stones.setMatrixAt(index, transform.matrix);
    }
    stones.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(({ clock }) => {
    const group = groupRef.current;
    const light = lightRef.current;
    if (!group || !light) return;

    if (createdAtRef.current === null) {
      createdAtRef.current = clock.elapsedTime;
    }
    const elapsedFromCreation = clock.elapsedTime - createdAtRef.current;
    const popInScale = evaluateSpringPopInScale(elapsedFromCreation, 0.38, prefersReducedMotion);
    group.scale.set(popInScale, popInScale, popInScale);

    const pulse = prefersReducedMotion ? 0 : Math.sin(clock.elapsedTime * 1.6 + spring.id) * 0.5 + 0.5;
    group.position.y = terrainY + (prefersReducedMotion ? 0 : pulse * 0.035);
    light.intensity = 0.7 + pulse * 0.35;
  });

  return (
    <group ref={groupRef} position={[world.worldX, terrainY, world.worldZ]}>
      <instancedMesh
        ref={stonesRef}
        args={[resources.stoneGeometry, resources.stoneMaterial, SPRING_STONE_COUNT]}
        castShadow={enableShadows}
        receiveShadow={enableShadows}
      />
      <mesh position={[0, 0.4, 0]} geometry={resources.glowGeometry} material={resources.glowMaterial} />
      <pointLight ref={lightRef} color="#69cfff" intensity={0.9} distance={5.5} decay={2} />
    </group>
  );
};

export const GlowingSpringPlacementTool3D: React.FC<GlowingSpringPlacementTool3DProps> = ({
  grid,
  flow,
  surface,
  moisture,
  forest,
  fauna,
  atmosphere,
  maxWaterfallSpouts,
  minWaterfallSpoutSpacingCells,
  waterfallRibbonWidthScale,
  floraWaterLevel,
  placementState,
  enabled,
  onPlacement,
  onSpawnFeedback,
  prefersReducedMotion = false,
  enableShadows = true,
}) => {
  // Single shared GPU pool for all planted springs + raycast hit plane (deterministically disposed)
  const sharedSpringResources = useMemo<SharedSpringResources>(
    () => ({
      stoneGeometry: new THREE.DodecahedronGeometry(0.23, 0),
      stoneMaterial: new THREE.MeshStandardMaterial({
        color: '#89969a',
        roughness: 0.88,
        metalness: 0.04,
      }),
      glowGeometry: new THREE.SphereGeometry(0.15, 12, 8),
      glowMaterial: new THREE.MeshBasicMaterial({
        color: '#7ec8e3',
        transparent: true,
        opacity: 0.88,
        toneMapped: true,
      }),
    }),
    [],
  );

  const raycastPlaneGeometry = useMemo(
    () => new THREE.PlaneGeometry(grid.width * grid.cellSize, grid.height * grid.cellSize),
    [grid.width, grid.height, grid.cellSize],
  );

  const raycastPlaneMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        colorWrite: false,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      sharedSpringResources.stoneGeometry.dispose();
      sharedSpringResources.stoneMaterial.dispose();
      sharedSpringResources.glowGeometry.dispose();
      sharedSpringResources.glowMaterial.dispose();
    },
    [sharedSpringResources],
  );

  useEffect(
    () => () => {
      raycastPlaneGeometry.dispose();
      raycastPlaneMaterial.dispose();
    },
    [raycastPlaneGeometry, raycastPlaneMaterial],
  );

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    if (!enabled || event.button !== 0) return;
    event.stopPropagation();
    const result = plantLivingSpring(
      grid,
      flow,
      placementState,
      event.point.x,
      event.point.z,
    );
    if (result.ok) {
      triggerTouchGameFeel('spring_plant', { prefersReducedMotion });
      onSpawnFeedback?.(event.point.x, event.point.y ?? 0, event.point.z, 'spring');
    } else {
      triggerTouchGameFeel('terra_touch', { prefersReducedMotion });
      onSpawnFeedback?.(event.point.x, event.point.y ?? 0, event.point.z, 'soil');
    }
    onPlacement?.(result);
  };

  return (
    <group>
      <WaterfallRibbonInstanced3D
        grid={grid}
        flow={flow}
        atmosphere={atmosphere}
        maxSpouts={maxWaterfallSpouts}
        minSpoutSpacingCells={minWaterfallSpoutSpacingCells}
        ribbonWidthScale={waterfallRibbonWidthScale}
        prefersReducedMotion={prefersReducedMotion}
      />
      <LivingWaterSurface3D
        grid={grid}
        flow={flow}
        surface={surface}
        atmosphere={atmosphere}
        prefersReducedMotion={prefersReducedMotion}
      />
      <WaterfallImpactParticles3D
        grid={grid}
        flow={flow}
        atmosphere={atmosphere}
        maxSpouts={maxWaterfallSpouts}
        minSpoutSpacingCells={minWaterfallSpoutSpacingCells}
        prefersReducedMotion={prefersReducedMotion}
      />
      {moisture && (
        <LivingSoilMoistureFlora3D
          grid={grid}
          moisture={moisture}
          flow={flow}
          waterLevel={floraWaterLevel}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={enableShadows}
        />
      )}
      {forest && (
        <LivingForestGrove3D
          grid={grid}
          forest={forest}
          flow={flow}
          waterLevel={floraWaterLevel}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={enableShadows}
        />
      )}
      {fauna && (
        <LivingBiomeFauna3D
          grid={grid}
          fauna={fauna}
          prefersReducedMotion={prefersReducedMotion}
        />
      )}
      {placementState.springs.map((spring) => (
        <GlowingSpringVisual
          key={spring.id}
          grid={grid}
          spring={spring}
          resources={sharedSpringResources}
          enableShadows={enableShadows}
          prefersReducedMotion={prefersReducedMotion}
        />
      ))}
      {enabled && (
        <mesh
          position={[0, grid.maxHeight + Math.max(0.1, grid.cellSize * 0.1), 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={raycastPlaneGeometry}
          material={raycastPlaneMaterial}
          onPointerDown={handlePointerDown}
        />
      )}
    </group>
  );
};

export default GlowingSpringPlacementTool3D;