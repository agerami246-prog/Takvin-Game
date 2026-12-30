import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingWaterSurfaceState } from '../utils/livingWaterSurfaceEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import type { SurfaceLiquidVisualMode } from '../utils/livingWaterHazardAndRewardEngine';
import {
  disposeLivingWaterSurfaceResources,
  disposeLivingWaterSurfaceState,
  updateLivingWaterSurface,
} from '../utils/livingWaterSurfaceEngine';

const SURFACE_OPACITY = 0.78;
const RIPPLE_FADE_DURATION = 1.2;
const WET_CELL_THRESHOLD = 0.014;
const DRY_CELL_SINK = 0.18;

const WATER_DAY_COLOR = new THREE.Color('#1fa7c9');
const WATER_SUNSET_COLOR = new THREE.Color('#2e90ab');
const WATER_NIGHT_COLOR = new THREE.Color('#1f5e7d');
const LAVA_HELL_COLOR = new THREE.Color('#ea580c');

interface LivingWaterSurface3DProps {
  grid: LivingTerrainGrid;
  flow: LivingWaterFlowState;
  surface: LivingWaterSurfaceState;
  atmosphere?: LivingAtmosphereState;
  visualMode?: SurfaceLiquidVisualMode;
  hazardStateRef?: React.MutableRefObject<{ visualMode: SurfaceLiquidVisualMode }>;
  prefersReducedMotion?: boolean;
}

export const LivingWaterSurface3D: React.FC<LivingWaterSurface3DProps> = ({
  grid,
  flow,
  surface,
  atmosphere,
  visualMode = 'water',
  hazardStateRef,
  prefersReducedMotion = false,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const width = Math.max(2, grid.width | 0);
  const height = Math.max(2, grid.height | 0);

  // Build exact 1:1 vertex grid aligned with LivingTerrainGrid vertices
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      (width - 1) * cellSize,
      (height - 1) * cellSize,
      width - 1,
      height - 1,
    );
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [cellSize, width, height]);

  const texture = useMemo(() => {
    const size = 64;
    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const offset = (y * size + x) * 4;
        const waveA = Math.sin((x / size) * Math.PI * 4 + (y / size) * Math.PI * 2);
        const waveB = Math.cos((y / size) * Math.PI * 4 - (x / size) * Math.PI * 2);
        const crest = Math.max(0, Math.min(1, 0.55 + (waveA + waveB) * 0.18));
        pixels[offset] = Math.round(132 + crest * 54);
        pixels[offset + 1] = Math.round(188 + crest * 46);
        pixels[offset + 2] = Math.round(205 + crest * 38);
        pixels[offset + 3] = Math.round(165 + crest * 55);
      }
    }
    const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1fa7c9',
        map: texture,
        transparent: true,
        opacity: SURFACE_OPACITY,
        blending: THREE.NormalBlending,
        roughness: 0.22,
        metalness: 0.1,
        side: THREE.FrontSide,
        depthWrite: false,
        toneMapped: true,
      }),
    [texture],
  );

  useEffect(() => () => {
    disposeLivingWaterSurfaceResources(geometry, material, texture);
    disposeLivingWaterSurfaceState(surface);
  }, [geometry, material, texture, surface]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const elapsedTime = prefersReducedMotion ? 0 : clock.elapsedTime;
    updateLivingWaterSurface(surface, grid, flow, elapsedTime);

    const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!positionAttr || !(positionAttr.array instanceof Float32Array)) return;

    const posArray = positionAttr.array;
    const shimmerCount = surface.shimmerOffsets.length;
    const halfSpanX = (width - 1) * cellSize * 0.5;
    const halfSpanZ = (height - 1) * cellSize * 0.5;
    const heights = grid.heights;
    const depths = flow.waterDepth;
    let hasWetVertices = false;

    for (let z = 0; z < height; z += 1) {
      const worldZ = z * cellSize - halfSpanZ;
      const rowOffset = z * width;

      for (let x = 0; x < width; x += 1) {
        const idx = rowOffset + x;
        const vOffset = idx * 3;
        if (vOffset + 2 >= posArray.length) break;

        const worldX = x * cellSize - halfSpanX;
        const terrainY = idx < heights.length && Number.isFinite(heights[idx]) ? heights[idx] : 0;
        const rawDepth = idx < depths.length && Number.isFinite(depths[idx]) ? depths[idx] : 0;

        posArray[vOffset] = worldX;
        posArray[vOffset + 2] = worldZ;

        if (rawDepth > WET_CELL_THRESHOLD) {
          hasWetVertices = true;
          const shimmer =
            !prefersReducedMotion && shimmerCount > 0
              ? surface.shimmerOffsets[idx % shimmerCount]
              : 0;

          let ripple = 0;
          if (!prefersReducedMotion) {
            for (let r = 0; r < surface.rippleCount; r += 1) {
              const dx = x - surface.rippleCentersX[r];
              const dz = z - surface.rippleCentersZ[r];
              const dist = Math.hypot(dx, dz);
              const age = surface.rippleAges[r];
              const wave = Math.sin(dist * 0.8 - age * 10) * Math.exp(-age / RIPPLE_FADE_DURATION);
              ripple += wave * surface.rippleStrengths[r] * 0.015;
            }
          }

          // Prevent water on steep cliff spillways from bulging sideways through adjacent rock walls
          let hasSteepDropNeighbor = false;
          if (x > 0 && heights[idx - 1] < terrainY - 1.5) hasSteepDropNeighbor = true;
          if (x + 1 < width && heights[idx + 1] < terrainY - 1.5) hasSteepDropNeighbor = true;
          if (z > 0 && heights[idx - width] < terrainY - 1.5) hasSteepDropNeighbor = true;
          if (z + 1 < height && heights[idx + width] < terrainY - 1.5) hasSteepDropNeighbor = true;
          const clampedDepth = hasSteepDropNeighbor ? Math.min(rawDepth, 0.11) : rawDepth;

          posArray[vOffset + 1] = terrainY + clampedDepth + shimmer + ripple;
        } else {
          // Tuck dry vertices cleanly beneath any adjacent wet basin surface so water never climbs or bleeds through cliff walls
          let minAdjacentWetWaterY = Number.POSITIVE_INFINITY;
          if (x > 0) {
            const nIdx = idx - 1;
            const nDepth = depths[nIdx];
            if (Number.isFinite(nDepth) && nDepth > WET_CELL_THRESHOLD && Number.isFinite(heights[nIdx])) {
              const wy = heights[nIdx] + nDepth;
              if (wy < minAdjacentWetWaterY) minAdjacentWetWaterY = wy;
            }
          }
          if (x + 1 < width) {
            const nIdx = idx + 1;
            const nDepth = depths[nIdx];
            if (Number.isFinite(nDepth) && nDepth > WET_CELL_THRESHOLD && Number.isFinite(heights[nIdx])) {
              const wy = heights[nIdx] + nDepth;
              if (wy < minAdjacentWetWaterY) minAdjacentWetWaterY = wy;
            }
          }
          if (z > 0) {
            const nIdx = idx - width;
            const nDepth = depths[nIdx];
            if (Number.isFinite(nDepth) && nDepth > WET_CELL_THRESHOLD && Number.isFinite(heights[nIdx])) {
              const wy = heights[nIdx] + nDepth;
              if (wy < minAdjacentWetWaterY) minAdjacentWetWaterY = wy;
            }
          }
          if (z + 1 < height) {
            const nIdx = idx + width;
            const nDepth = depths[nIdx];
            if (Number.isFinite(nDepth) && nDepth > WET_CELL_THRESHOLD && Number.isFinite(heights[nIdx])) {
              const wy = heights[nIdx] + nDepth;
              if (wy < minAdjacentWetWaterY) minAdjacentWetWaterY = wy;
            }
          }

          if (minAdjacentWetWaterY < Number.POSITIVE_INFINITY) {
            posArray[vOffset + 1] = Math.min(terrainY - DRY_CELL_SINK, minAdjacentWetWaterY - 0.25);
          } else {
            posArray[vOffset + 1] = terrainY - 0.65;
          }
        }
      }
    }

    positionAttr.needsUpdate = true;
    mesh.visible = hasWetVertices;

    if (!prefersReducedMotion) {
      texture.offset.x = (elapsedTime * 0.03) % 1;
      texture.offset.y = (elapsedTime * 0.025) % 1;
    }

    const effectiveMode = hazardStateRef?.current.visualMode ?? visualMode;
    if (effectiveMode === 'hell_lava') {
      material.color.lerp(LAVA_HELL_COLOR, 0.14);
      material.opacity = 0.92;
      material.emissive.set('#9a3412');
      material.emissiveIntensity = 0.55;
    } else {
      material.emissive.set('#083344');
      material.emissiveIntensity = 0.06;
      material.opacity = SURFACE_OPACITY;
      const targetColor =
        atmosphere?.targetPreset === 'snowy_night'
          ? WATER_NIGHT_COLOR
          : atmosphere?.targetPreset === 'amber_sunset'
            ? WATER_SUNSET_COLOR
            : WATER_DAY_COLOR;
      material.color.lerp(targetColor, 0.12);
    }
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      position={[0, 0, 0]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
      renderOrder={2}
    />
  );
};

export default LivingWaterSurface3D;