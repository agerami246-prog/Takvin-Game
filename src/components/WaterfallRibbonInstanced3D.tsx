import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingWaterFlowState } from '../utils/livingWaterFlowEngine';
import type { LivingAtmosphereState } from '../utils/livingAtmosphereLightingEngine';
import {
  createCurvedWaterfallRibbonGeometry,
  createWaterfallFlowTexture,
  disposeWaterfallRibbonResources,
  WATERFALL_RIBBON_LENGTH_SEGMENTS,
  WATERFALL_RIBBON_WIDTH_SEGMENTS,
  writeCurvedWaterfallRibbons,
} from '../utils/waterfallRibbonEngine';

export interface WaterfallRibbonInstanced3DProps {
  grid: LivingTerrainGrid;
  flow: LivingWaterFlowState;
  atmosphere?: LivingAtmosphereState;
  maxSpouts?: number;
  minSpoutSpacingCells?: number;
  ribbonWidthScale?: number;
  cliffForwardOffset?: number;
  verticalOverlap?: number;
  prefersReducedMotion?: boolean;
}

const DAY_WATERFALL_COLOR = new THREE.Color('#7be2ee');
const SUNSET_WATERFALL_COLOR = new THREE.Color('#86d5cb');
const NIGHT_WATERFALL_COLOR = new THREE.Color('#6db4da');

const DAY_EMISSIVE_COLOR = new THREE.Color('#237a8a');
const SUNSET_EMISSIVE_COLOR = new THREE.Color('#3a6e70');
const NIGHT_EMISSIVE_COLOR = new THREE.Color('#24567c');

const DAY_FOAM_COLOR = new THREE.Color('#e5f8fb');
const SUNSET_FOAM_COLOR = new THREE.Color('#f0e5d0');
const NIGHT_FOAM_COLOR = new THREE.Color('#cbe4f7');

function computeWaterfallSignature(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  widthScale: number,
): number {
  const crownCount = Number.isFinite(flow.waterfallCrownCount)
    ? Math.max(0, Math.floor(flow.waterfallCrownCount))
    : 0;
  let sig = flow.tick * 131 + crownCount * 17 + Math.round(widthScale * 100);
  const sampleLimit = Math.min(crownCount, 8, flow.waterfallCrownX.length);
  for (let i = 0; i < sampleLimit; i += 1) {
    const cx = flow.waterfallCrownX[i];
    const cz = flow.waterfallCrownZ[i];
    const lx = flow.waterfallLowerCellX[i];
    const lz = flow.waterfallLowerCellZ[i];
    if (cx >= 0 && cz >= 0 && cx < grid.width && cz < grid.height) {
      const h = grid.heights[cz * grid.width + cx];
      if (Number.isFinite(h)) sig += Math.round(h * 100) * (i + 1);
    }
    if (lx >= 0 && lz >= 0 && lx < grid.width && lz < grid.height) {
      const h = grid.heights[lz * grid.width + lx];
      if (Number.isFinite(h)) sig += Math.round(h * 100) * (i + 3);
    }
  }
  return sig;
}

export const WaterfallRibbonInstanced3D: React.FC<WaterfallRibbonInstanced3DProps> = ({
  grid,
  flow,
  atmosphere,
  maxSpouts,
  minSpoutSpacingCells = 2,
  ribbonWidthScale = 0.78,
  cliffForwardOffset = 0.16,
  verticalOverlap = 0.24,
  prefersReducedMotion = false,
}) => {
  const { gl } = useThree();
  const poolCapacity = Math.max(1, Math.min(12, maxSpouts ?? 6));
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lastSignatureRef = useRef<number>(Number.NaN);
  const activeCountRef = useRef<number>(0);

  const geometries = useMemo(
    () =>
      Array.from({ length: poolCapacity }, () =>
        createCurvedWaterfallRibbonGeometry(
          WATERFALL_RIBBON_LENGTH_SEGMENTS,
          WATERFALL_RIBBON_WIDTH_SEGMENTS,
        ),
      ),
    [poolCapacity],
  );

  const texture = useMemo(() => createWaterfallFlowTexture(128, 256), []);

  const shaderUniforms = useMemo(
    () => ({
      uFoamColor: { value: new THREE.Color('#f0e5d0') },
      uFlowTime: { value: 0 },
    }),
    [],
  );

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#86d5cb',
      map: texture,
      emissive: new THREE.Color('#3a6e70'),
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.88,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: true,
    });

    mat.customProgramCacheKey = () => 'takvin_curved_waterfall_v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoamColor = shaderUniforms.uFoamColor;
      shader.uniforms.uFlowTime = shaderUniforms.uFlowTime;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec2 aRibbonMask;
varying vec2 vRibbonMask;
varying vec2 vRawUv;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  vRibbonMask = aRibbonMask;
  vRawUv = uv;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uFoamColor;
uniform float uFlowTime;
varying vec2 vRibbonMask;
varying vec2 vRawUv;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  float lateralFade = smoothstep(0.0, 0.22, vRawUv.x) * smoothstep(1.0, 0.78, vRawUv.x);
  float foamShimmer = 0.5 + 0.5 * sin(vRawUv.x * 26.0 + uFlowTime * 3.1) * cos(vRawUv.y * 38.0 - uFlowTime * 5.2);
  float crestWeight = clamp(vRibbonMask.y * (0.56 + foamShimmer * 0.34), 0.0, 0.84);
  diffuseColor.rgb = mix(diffuseColor.rgb, uFoamColor, crestWeight * 0.68);
  diffuseColor.a = clamp(diffuseColor.a + crestWeight * 0.22, 0.0, 0.90) * vRibbonMask.x * lateralFade;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  totalEmissiveRadiance += uFoamColor * crestWeight * 0.14;`,
        );
    };

    return mat;
  }, [texture, shaderUniforms]);

  useEffect(() => {
    const maxAniso = gl?.capabilities?.getMaxAnisotropy?.() ?? 1;
    texture.anisotropy = Math.max(1, Math.min(4, maxAniso));
    texture.needsUpdate = true;
  }, [gl, texture]);

  // Pre-allocated write options ref (zero per-frame allocations)
  const writeOptionsRef = useRef<{
    maxSpouts?: number;
    minSpoutSpacingCells?: number;
    ribbonWidthScale?: number;
    cliffForwardOffset?: number;
    verticalOverlap?: number;
  }>({
    maxSpouts,
    minSpoutSpacingCells,
    ribbonWidthScale,
    cliffForwardOffset,
    verticalOverlap,
  });
  writeOptionsRef.current.maxSpouts = maxSpouts;
  writeOptionsRef.current.minSpoutSpacingCells = minSpoutSpacingCells;
  writeOptionsRef.current.ribbonWidthScale = ribbonWidthScale;
  writeOptionsRef.current.cliffForwardOffset = cliffForwardOffset;
  writeOptionsRef.current.verticalOverlap = verticalOverlap;

  // Initialize curved geometries on mount/pool change
  useEffect(() => {
    const active = writeCurvedWaterfallRibbons(grid, flow, geometries, writeOptionsRef.current);
    activeCountRef.current = active;
    lastSignatureRef.current = computeWaterfallSignature(grid, flow, ribbonWidthScale);
    for (let i = 0; i < geometries.length; i += 1) {
      const mesh = meshRefs.current[i];
      if (mesh) mesh.visible = i < active;
    }
  }, [grid, flow, geometries, ribbonWidthScale]);

  useEffect(() => () => {
    disposeWaterfallRibbonResources(geometries, material, texture);
  }, [geometries, material, texture]);

  useFrame(({ clock }) => {
    const sig = computeWaterfallSignature(grid, flow, ribbonWidthScale);
    if (sig !== lastSignatureRef.current) {
      lastSignatureRef.current = sig;
      activeCountRef.current = writeCurvedWaterfallRibbons(
        grid,
        flow,
        geometries,
        writeOptionsRef.current,
      );
    }

    const activeCount = activeCountRef.current;
    for (let i = 0; i < geometries.length; i += 1) {
      const mesh = meshRefs.current[i];
      if (mesh) {
        mesh.visible = i < activeCount;
      }
    }

    const elapsed = prefersReducedMotion ? 0 : clock.elapsedTime;
    texture.offset.y = prefersReducedMotion ? 0 : -((elapsed * 1.1) % 1);
    shaderUniforms.uFlowTime.value = elapsed;

    if (atmosphere) {
      const isNight = atmosphere.targetPreset === 'snowy_night';
      const isSunset = atmosphere.targetPreset === 'amber_sunset';
      const targetColor = isNight
        ? NIGHT_WATERFALL_COLOR
        : isSunset
          ? SUNSET_WATERFALL_COLOR
          : DAY_WATERFALL_COLOR;
      const targetEmissive = isNight
        ? NIGHT_EMISSIVE_COLOR
        : isSunset
          ? SUNSET_EMISSIVE_COLOR
          : DAY_EMISSIVE_COLOR;
      const targetFoam = isNight
        ? NIGHT_FOAM_COLOR
        : isSunset
          ? SUNSET_FOAM_COLOR
          : DAY_FOAM_COLOR;

      material.color.lerp(targetColor, 0.08);
      material.emissive.lerp(targetEmissive, 0.08);
      shaderUniforms.uFoamColor.value.lerp(targetFoam, 0.08);
    }
  });

  return (
    <group name="curved_waterfall_ribbons">
      {geometries.map((geometry, idx) => (
        <mesh
          key={`curved_waterfall_ribbon_${idx}`}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          geometry={geometry}
          material={material}
          frustumCulled={false}
          castShadow={false}
          receiveShadow={false}
          renderOrder={3}
        />
      ))}
    </group>
  );
};

export default WaterfallRibbonInstanced3D;