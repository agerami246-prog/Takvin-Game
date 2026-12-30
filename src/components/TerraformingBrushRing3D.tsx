import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import {
  BrushRingPulseSample,
  DEFAULT_BRUSH_RING_COLORS,
  DEFAULT_BRUSH_RING_RADIUS,
  MAX_BRUSH_RING_RADIUS,
  MIN_BRUSH_RING_RADIUS,
  evaluateBrushRingPulse,
  sampleTerrainHeightBilinear,
  writeTerrainNormalAtWorld,
} from '../utils/terraformingBrushRingEngine';
import {
  TerraformingToolId,
  resolveTerraformingToolTheme,
  stepBrushColorTransition,
} from '../utils/terraformingToolThemeEngine';

export interface TerraformingBrushRing3DProps {
  grid: LivingTerrainGrid;
  worldX: number;
  worldZ: number;
  positionRef?: React.MutableRefObject<{ x: number; z: number; visible: boolean }>;
  toolId?: TerraformingToolId;
  radius?: number;
  visible?: boolean;
  isActivePress?: boolean;
  primaryHex?: string;
  haloHex?: string;
  prefersReducedMotion?: boolean;
  smoothingLambda?: number;
}

// Pre-allocated module-level math scratch objects for 100% zero-allocation useFrame ticks
const _upAxis = new THREE.Vector3(0, 1, 0);
const _targetNormalVec = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _normalScratch = { x: 0, y: 1, z: 0 };
const _pulseScratch: BrushRingPulseSample = {
  scaleMultiplier: 1,
  primaryOpacity: 0.68,
  haloOpacity: 0.28,
  yHoverOffset: 0.038,
};
const _colorStepScratch = {
  currentRgb: [1, 1, 1] as [number, number, number],
  targetRgb: [1, 1, 1] as readonly [number, number, number],
  deltaSec: 0.016,
};

function sanitizeRadius(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_BRUSH_RING_RADIUS;
  }
  if (value < MIN_BRUSH_RING_RADIUS) return MIN_BRUSH_RING_RADIUS;
  if (value > MAX_BRUSH_RING_RADIUS) return MAX_BRUSH_RING_RADIUS;
  return value;
}

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

export const TerraformingBrushRing3D: React.FC<TerraformingBrushRing3DProps> = ({
  grid,
  worldX,
  worldZ,
  positionRef,
  toolId,
  radius = DEFAULT_BRUSH_RING_RADIUS,
  visible = true,
  isActivePress = false,
  primaryHex = DEFAULT_BRUSH_RING_COLORS.primaryHex,
  haloHex = DEFAULT_BRUSH_RING_COLORS.haloHex,
  prefersReducedMotion = false,
  smoothingLambda = 20,
}) => {
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const smoothedQuatRef = useRef<THREE.Quaternion>(new THREE.Quaternion());
  const hasInitializedOrientationRef = useRef<boolean>(false);

  const activeToolTheme = toolId !== undefined ? resolveTerraformingToolTheme(toolId) : null;
  const safePrimaryHex = activeToolTheme
    ? activeToolTheme.primaryHex
    : sanitizeHex(primaryHex, DEFAULT_BRUSH_RING_COLORS.primaryHex);
  const safeHaloHex = activeToolTheme
    ? activeToolTheme.haloHex
    : sanitizeHex(haloHex, DEFAULT_BRUSH_RING_COLORS.haloHex);
  const safeRadius = sanitizeRadius(radius);

  const primaryRgbRef = useRef<[number, number, number]>(
    activeToolTheme
      ? [
          activeToolTheme.primaryRgb[0],
          activeToolTheme.primaryRgb[1],
          activeToolTheme.primaryRgb[2],
        ]
      : [251 / 255, 191 / 255, 36 / 255],
  );
  const haloRgbRef = useRef<[number, number, number]>(
    activeToolTheme
      ? [
          activeToolTheme.haloRgb[0],
          activeToolTheme.haloRgb[1],
          activeToolTheme.haloRgb[2],
        ]
      : [56 / 255, 189 / 255, 248 / 255],
  );

  // Unit-radius geometries (scaled dynamically via group scale for zero geometry churn)
  const primaryGeometry = useMemo(() => new THREE.RingGeometry(0.84, 1.0, 48), []);
  const haloGeometry = useMemo(() => new THREE.RingGeometry(0.66, 1.18, 48), []);

  const primaryMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: safePrimaryHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const haloMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: safeHaloHex,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        toneMapped: false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!activeToolTheme) {
      primaryMaterial.color.set(safePrimaryHex);
    }
  }, [activeToolTheme, primaryMaterial, safePrimaryHex]);

  useEffect(() => {
    if (!activeToolTheme) {
      haloMaterial.color.set(safeHaloHex);
    }
  }, [activeToolTheme, haloMaterial, safeHaloHex]);

  useEffect(() => {
    return () => {
      primaryGeometry.dispose();
      haloGeometry.dispose();
      primaryMaterial.dispose();
      haloMaterial.dispose();
    };
  }, [primaryGeometry, haloGeometry, primaryMaterial, haloMaterial]);

  useFrame((state, delta) => {
    const group = rootGroupRef.current;
    if (!group) return;

    const liveX = positionRef ? positionRef.current.x : worldX;
    const liveZ = positionRef ? positionRef.current.z : worldZ;
    const liveVisible = positionRef ? visible && positionRef.current.visible : visible;

    const coordsValid =
      typeof liveX === 'number' &&
      Number.isFinite(liveX) &&
      typeof liveZ === 'number' &&
      Number.isFinite(liveZ);

    const shouldBeVisible = Boolean(liveVisible && grid && coordsValid);
    if (group.visible !== shouldBeVisible) {
      group.visible = shouldBeVisible;
    }
    if (!shouldBeVisible) {
      return;
    }

    const elapsedSec = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const pulse = evaluateBrushRingPulse(elapsedSec, isActivePress, _pulseScratch);

    const terrainY = sampleTerrainHeightBilinear(grid, liveX, liveZ);
    writeTerrainNormalAtWorld(grid, liveX, liveZ, _normalScratch);

    _targetNormalVec.set(_normalScratch.x, _normalScratch.y, _normalScratch.z);
    if (_targetNormalVec.lengthSq() <= 1e-8) {
      _targetNormalVec.set(0, 1, 0);
    } else {
      _targetNormalVec.normalize();
    }

    _targetQuat.setFromUnitVectors(_upAxis, _targetNormalVec);

    const dt = typeof delta === 'number' && Number.isFinite(delta)
      ? Math.min(Math.max(delta, 0), 0.1)
      : 0.016;
    const lambda =
      typeof smoothingLambda === 'number' && Number.isFinite(smoothingLambda) && smoothingLambda > 0
        ? smoothingLambda
        : 20;

    if (!hasInitializedOrientationRef.current || prefersReducedMotion) {
      smoothedQuatRef.current.copy(_targetQuat);
      hasInitializedOrientationRef.current = true;
    } else {
      const alpha = 1 - Math.exp(-lambda * dt);
      smoothedQuatRef.current.slerp(_targetQuat, alpha);
    }

    group.quaternion.copy(smoothedQuatRef.current);

    const hover = pulse.yHoverOffset;
    group.position.set(
      liveX + _targetNormalVec.x * hover,
      terrainY + _targetNormalVec.y * hover,
      liveZ + _targetNormalVec.z * hover,
    );

    const effectiveRadius = Math.max(
      MIN_BRUSH_RING_RADIUS,
      safeRadius * pulse.scaleMultiplier,
    );
    group.scale.set(effectiveRadius, effectiveRadius, effectiveRadius);

    primaryMaterial.opacity = pulse.primaryOpacity;
    haloMaterial.opacity = pulse.haloOpacity;

    if (activeToolTheme) {
      if (prefersReducedMotion) {
        primaryRgbRef.current[0] = activeToolTheme.primaryRgb[0];
        primaryRgbRef.current[1] = activeToolTheme.primaryRgb[1];
        primaryRgbRef.current[2] = activeToolTheme.primaryRgb[2];
        haloRgbRef.current[0] = activeToolTheme.haloRgb[0];
        haloRgbRef.current[1] = activeToolTheme.haloRgb[1];
        haloRgbRef.current[2] = activeToolTheme.haloRgb[2];
      } else {
        _colorStepScratch.currentRgb = primaryRgbRef.current;
        _colorStepScratch.targetRgb = activeToolTheme.primaryRgb;
        _colorStepScratch.deltaSec = dt;
        stepBrushColorTransition(_colorStepScratch);

        _colorStepScratch.currentRgb = haloRgbRef.current;
        _colorStepScratch.targetRgb = activeToolTheme.haloRgb;
        _colorStepScratch.deltaSec = dt;
        stepBrushColorTransition(_colorStepScratch);
      }
      primaryMaterial.color.setRGB(
        primaryRgbRef.current[0],
        primaryRgbRef.current[1],
        primaryRgbRef.current[2],
      );
      haloMaterial.color.setRGB(
        haloRgbRef.current[0],
        haloRgbRef.current[1],
        haloRgbRef.current[2],
      );
    }
  });

  const initialCoordsValid =
    typeof worldX === 'number' &&
    Number.isFinite(worldX) &&
    typeof worldZ === 'number' &&
    Number.isFinite(worldZ);
  const initialY =
    grid && initialCoordsValid
      ? sampleTerrainHeightBilinear(grid, worldX, worldZ) + 0.038
      : 0.038;

  return (
    <group
      ref={rootGroupRef}
      name="terraforming_brush_ring_3d"
      position={[
        initialCoordsValid ? worldX : 0,
        initialY,
        initialCoordsValid ? worldZ : 0,
      ]}
      scale={[safeRadius, safeRadius, safeRadius]}
      visible={Boolean(visible && grid && initialCoordsValid)}
    >
      <mesh
        name="terraforming_brush_ring_halo"
        geometry={haloGeometry}
        material={haloMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={4}
      />
      <mesh
        name="terraforming_brush_ring_primary"
        geometry={primaryGeometry}
        material={primaryMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={5}
      />
    </group>
  );
};

export default TerraformingBrushRing3D;
