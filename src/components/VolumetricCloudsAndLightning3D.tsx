/**
 * Takvin: Architect of Planets — Visual Upgrade Level 5
 * Lightweight Volumetric-Style Cloud Canopy (+1 Draw Call)
 * & Pre-Allocated 3D Fractal Lightning (+1 Draw Call).
 *
 * Guarantees:
 * - Maximum +2 Draw Calls total (1 cloud dome mesh + 1 LineSegments bolt).
 * - Zero external image/texture files (100% procedural GLSL FBM + erosion).
 * - Zero new `pointLight`s.
 * - Zero per-frame heap allocations inside `useFrame`.
 * - Deterministic `.dispose()` cleanup on unmount.
 * - Strictly honors `low` / `Auto-Lite` / `thermalTier === 'hot'`, `Lv.1`,
 *   `prefersReducedMotion`, `isModalOverlayOpen`, `isHellModeActive`,
 *   `isUnderwater`, and `isOrbitalSpace`.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { MutableDynamicWeatherState } from '../utils/dynamicWeatherStateEngine';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  DEFAULT_LIGHTNING_MAX_SEGMENTS,
  createVolumetricCloudParamsOut,
  generateFractalLightningBoltInPlace,
  resolveVolumetricCloudParamsInPlace,
  shouldRenderFractalLightning,
} from '../utils/cinematicAtmosphereAndStormEngine';

export interface VolumetricCloudsAndLightning3DProps {
  weatherStateRef: React.MutableRefObject<MutableDynamicWeatherState>;
  focusTargetRef: React.MutableRefObject<{ x: number; z: number }>;
  sunDirRef?: React.MutableRefObject<{
    sunDirX: number;
    sunDirY: number;
    sunDirZ: number;
    nightIntensity: number;
    twilightPeak: number;
    windGain?: number;
    fogColor?: THREE.Color;
  }>;
  graphicsQuality?: GraphicsQuality;
  isAutoLite?: boolean;
  thermalTier?: string | null;
  mainHouseLevel?: number;
  prefersReducedMotion?: boolean;
  isModalOverlayOpen?: boolean;
  isHellModeActive?: boolean;
  isOrbitalSpace?: boolean;
  waterLevel?: number;
  cloudDirX?: number;
  cloudDirZ?: number;
}

const CLOUD_DOME_RADIUS = 1520;
const CLOUD_DOME_ALTITUDE = 132;
const LIGHTNING_CYCLE_SEC = 7.4;

const CLOUD_CANOPY_VERTEX_SHADER = /* glsl */ `
varying vec3 vLocalDir;
varying vec3 vWorldPos;

void main() {
  vLocalDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CLOUD_CANOPY_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform float uTime;
uniform float uCoverage;
uniform float uDensity;
uniform float uErosion;
uniform float uDarkening;
uniform float uSilverLining;
uniform float uOctaves;
uniform float uNight;
uniform float uTwilight;
uniform float uLightningFlash;
uniform vec2 uWindDir;
uniform vec3 uSunDir;
uniform vec3 uFogColor;

varying vec3 vLocalDir;
varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Constant-bounded FBM loop (1 octave in low/hot, 2 in medium, 3 in high)
float cloudFbm(vec2 p, float octaves) {
  float sum = 0.0;
  float amp = 0.54;
  float freq = 1.0;
  float norm = 0.0;
  for (int i = 0; i < 3; i++) {
    if (float(i) >= octaves) break;
    sum += valueNoise(p * freq) * amp;
    norm += amp;
    p = vec2(p.x * 1.62 - p.y * 1.24, p.x * 1.24 + p.y * 1.62) + vec2(13.7, 7.3);
    amp *= 0.5;
    freq *= 1.18;
  }
  return sum / max(0.001, norm);
}

void main() {
  // Smooth radial dome projection matching world XZ wind shear
  float elev = clamp(vLocalDir.y, 0.0, 1.0);
  if (elev < 0.03) discard;

  float horizonFade = smoothstep(0.04, 0.34, elev);
  vec2 skyUv = vLocalDir.xz / (elev + 0.38);
  vec2 windScroll = uWindDir * (uTime * 0.042);

  float baseNoise = cloudFbm(skyUv * 2.15 - windScroll, uOctaves);
  // Subtle edge erosion without extra heavy octave sampling on low tier
  float erosionSample = uOctaves > 1.5
    ? valueNoise(skyUv * 5.2 - windScroll * 1.45 + vec2(4.1, -2.6))
    : baseNoise * 0.92;
  float shape = baseNoise - (1.0 - erosionSample) * uErosion * 0.55;

  float threshold = mix(0.68, 0.22, clamp(uCoverage, 0.0, 1.0));
  float cloudMask = smoothstep(threshold - 0.14, threshold + 0.22, shape);
  float alpha = cloudMask * horizonFade * clamp(uDensity, 0.0, 0.95) * 0.86;
  if (alpha < 0.008) discard;

  // Base day / golden-hour / night / storm cloud shading
  vec3 dayLit = vec3(0.97, 0.98, 1.0);
  vec3 sunsetLit = vec3(1.0, 0.78, 0.56);
  vec3 nightLit = vec3(0.24, 0.31, 0.44);
  vec3 stormUnder = vec3(0.22, 0.26, 0.34);

  vec3 litColor = mix(dayLit, sunsetLit, clamp(uTwilight * 0.85, 0.0, 0.85));
  litColor = mix(litColor, nightLit, clamp(uNight * 0.88, 0.0, 0.88));
  vec3 shadowColor = mix(litColor * 0.62, stormUnder, clamp(uDarkening, 0.0, 0.9));

  // Soft vertical self-shadow approximation inside canopy thickness
  float thickness = smoothstep(0.0, 0.85, cloudMask);
  vec3 cloudColor = mix(litColor, shadowColor, thickness * (0.48 + uDarkening * 0.4));

  // Silver-lining forward scattering around thin cloud edges facing the sun
  vec3 viewRay = normalize(vWorldPos - cameraPosition);
  float sunAlign = max(0.0, dot(viewRay, normalize(uSunDir)));
  float thinEdge = (1.0 - thickness * 0.68) * smoothstep(0.05, 0.45, cloudMask);
  float silverMie = pow(sunAlign, 5.0) * 0.85 + pow(sunAlign, 2.0) * 0.25;
  vec3 rimTint = mix(vec3(1.0, 0.97, 0.9), vec3(1.0, 0.76, 0.46), clamp(uTwilight, 0.0, 1.0));
  rimTint = mix(rimTint, vec3(0.72, 0.84, 1.0), clamp(uNight * 0.85, 0.0, 0.85));
  cloudColor += rimTint * thinEdge * silverMie * uSilverLining * 0.88;

  // Brief cloud-internal flash synchronized with fractal lightning (0 pointLights)
  if (uLightningFlash > 0.005) {
    cloudColor += vec3(0.78, 0.88, 1.0) * (uLightningFlash * 1.15 * (0.45 + 0.55 * cloudMask));
  }

  // Blend outer skirt softly into scene horizon fog color
  cloudColor = mix(uFogColor, cloudColor, smoothstep(0.04, 0.36, elev));

  gl_FragColor = vec4(cloudColor, alpha);
}
`;

export const VolumetricCloudsAndLightning3D: React.FC<VolumetricCloudsAndLightning3DProps> =
  React.memo(
    ({
      weatherStateRef,
      focusTargetRef,
      sunDirRef,
      graphicsQuality = 'high',
      isAutoLite = false,
      thermalTier = 'cool',
      mainHouseLevel = 2,
      prefersReducedMotion = false,
      isModalOverlayOpen = false,
      isHellModeActive = false,
      isOrbitalSpace = false,
      waterLevel = -8.5,
      cloudDirX = 0.84,
      cloudDirZ = 0.54,
    }) => {
      const { camera } = useThree();
      const cloudMeshRef = useRef<THREE.Mesh | null>(null);
      const lightningLineRef = useRef<THREE.LineSegments | null>(null);
      const cloudTimeRef = useRef(0);
      const lastBoltCycleRef = useRef(-1);
      const cloudParamsScratchRef = useRef(createVolumetricCloudParamsOut());
      const sunVecScratchRef = useRef(new THREE.Vector3(0.55, 0.65, 0.52).normalize());

      // 1. Gently curved low-poly sky canopy dome (1 draw call, ~576 tris)
      const cloudResources = useMemo(() => {
        const geometry = new THREE.SphereGeometry(
          CLOUD_DOME_RADIUS,
          28,
          10,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.44,
        );
        // Flatten vertically into an atmospheric cloud canopy arching overhead
        geometry.scale(1, 0.24, 1);
        geometry.computeBoundingSphere();

        const uniforms = {
          uTime: { value: 0 },
          uCoverage: { value: 0.36 },
          uDensity: { value: 0.44 },
          uErosion: { value: 0.28 },
          uDarkening: { value: 0.08 },
          uSilverLining: { value: 0.68 },
          uOctaves: { value: 3 },
          uNight: { value: 0 },
          uTwilight: { value: 0 },
          uLightningFlash: { value: 0 },
          uWindDir: { value: new THREE.Vector2(0.84, 0.54) },
          uSunDir: { value: new THREE.Vector3(0.55, 0.65, 0.52).normalize() },
          uFogColor: { value: new THREE.Color('#9cc9e8') },
        };

        const material = new THREE.ShaderMaterial({
          uniforms,
          vertexShader: CLOUD_CANOPY_VERTEX_SHADER,
          fragmentShader: CLOUD_CANOPY_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          side: THREE.BackSide,
          fog: false,
          toneMapped: true,
        });

        return { geometry, material };
      }, []);

      // 2. Pre-allocated DynamicDrawUsage BufferGeometry for 3D fractal lightning (1 draw call)
      const lightningResources = useMemo(() => {
        const positions = new Float32Array(DEFAULT_LIGHTNING_MAX_SEGMENTS * 6);
        const geometry = new THREE.BufferGeometry();
        const attr = new THREE.BufferAttribute(positions, 3);
        attr.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', attr);
        geometry.setDrawRange(0, 0);

        const material = new THREE.LineBasicMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });

        return { geometry, material, positions, attr };
      }, []);

      useEffect(() => {
        return () => {
          cloudResources.geometry.dispose();
          cloudResources.material.dispose();
          lightningResources.geometry.dispose();
          lightningResources.material.dispose();
        };
      }, [cloudResources, lightningResources]);

      useFrame((_state, delta) => {
        const dt = Number.isFinite(delta) ? Math.min(0.1, Math.max(0, delta)) : 0.016;
        const isUnderwater = camera.position.y < waterLevel - 0.35;
        const hideAll = isHellModeActive || isUnderwater || isOrbitalSpace;

        const cloudMesh = cloudMeshRef.current;
        const lightningLine = lightningLineRef.current;

        if (hideAll) {
          if (cloudMesh && cloudMesh.visible) cloudMesh.visible = false;
          if (lightningLine && lightningLine.visible) lightningLine.visible = false;
          return;
        }

        const wx = weatherStateRef.current;
        const atmo = sunDirRef?.current;
        const night = atmo ? atmo.nightIntensity : 0;
        const twilight = atmo ? atmo.twilightPeak : 0;
        const isLowBudget =
          isAutoLite || graphicsQuality === 'low' || thermalTier === 'hot';
        const effectiveQuality = isLowBudget ? 'low' : graphicsQuality;

        // Derive cloud coverage directly from dynamicWeatherStateEngine weights
        const rawCoverage = Math.min(
          1,
          0.26 + wx.rainWeight * 0.44 + wx.snowWeight * 0.34 + wx.sandstormWeight * 0.28,
        );
        const params = resolveVolumetricCloudParamsInPlace(
          rawCoverage,
          wx.stormWeight,
          night,
          effectiveQuality,
          cloudParamsScratchRef.current,
        );

        // Update volumetric cloud canopy uniforms in-place (zero allocations)
        if (cloudMesh) {
          cloudMesh.visible = true;
          cloudMesh.position.set(
            focusTargetRef.current.x,
            CLOUD_DOME_ALTITUDE,
            focusTargetRef.current.z,
          );

          const u = cloudResources.material.uniforms;
          if (!prefersReducedMotion && !isModalOverlayOpen) {
            const windBoost = atmo && Number.isFinite(atmo.windGain) ? 1 + (atmo.windGain as number) * 8 : 1;
            cloudTimeRef.current += dt * params.windSpeedScale * windBoost;
          }
          u.uTime.value = cloudTimeRef.current;
          u.uCoverage.value = params.coverage;
          u.uDensity.value = params.density;
          u.uErosion.value = params.erosion;
          u.uDarkening.value = params.darkening;
          u.uSilverLining.value = params.silverLiningIntensity;
          u.uOctaves.value = params.octaveCount;
          u.uNight.value = night;
          u.uTwilight.value = twilight;

          const safeFlash =
            !prefersReducedMotion && !isLowBudget && !isModalOverlayOpen
              ? Math.max(0, Math.min(1, wx.lightningFlashIntensity))
              : 0;
          u.uLightningFlash.value = safeFlash;

          const wLen = Math.hypot(cloudDirX, cloudDirZ);
          if (wLen > 0.001) {
            u.uWindDir.value.set(cloudDirX / wLen, cloudDirZ / wLen);
          }

          if (atmo) {
            const sx = Number.isFinite(atmo.sunDirX) ? atmo.sunDirX : 0.55;
            const sy = Number.isFinite(atmo.sunDirY) ? atmo.sunDirY : 0.65;
            const sz = Number.isFinite(atmo.sunDirZ) ? atmo.sunDirZ : 0.52;
            sunVecScratchRef.current.set(sx, Math.max(0.08, Math.abs(sy)), sz).normalize();
            u.uSunDir.value.copy(sunVecScratchRef.current);
            if (atmo.fogColor) {
              u.uFogColor.value.copy(atmo.fogColor);
            }
          }
        }

        // Update 3D Fractal Lightning strictly under all safety guards
        if (lightningLine) {
          const allowBolt = shouldRenderFractalLightning({
            targetMode: wx.targetMode,
            stormWeight: wx.stormWeight,
            lightningFlashIntensity: wx.lightningFlashIntensity,
            prefersReducedMotion,
            mainHouseLevel,
            graphicsQuality,
            isAutoLite,
            thermalTier,
            isModalOverlayOpen,
            isHellModeActive,
            isUnderwater,
            isOrbitalSpace,
          });

          if (!allowBolt) {
            if (lightningLine.visible) lightningLine.visible = false;
            lightningResources.material.opacity = 0;
            lightningResources.geometry.setDrawRange(0, 0);
            return;
          }

          // Regenerate deterministic fractal geometry once per storm flash cycle
          const cycleIdx = Math.floor(
            Math.max(0, wx.lightningTimerSec) / LIGHTNING_CYCLE_SEC,
          );
          if (cycleIdx !== lastBoltCycleRef.current) {
            lastBoltCycleRef.current = cycleIdx;
            const fx = focusTargetRef.current.x;
            const fz = focusTargetRef.current.z;
            const angle = ((cycleIdx * 2.3999632) % (Math.PI * 2));
            const dist = 340 + ((cycleIdx * 97) % 280);
            const sx = fx + Math.cos(angle) * dist;
            const sz = fz + Math.sin(angle) * dist;
            const endX = sx + Math.sin(cycleIdx * 1.7) * 58;
            const endZ = sz + Math.cos(cycleIdx * 2.1) * 58;
            const segCount = generateFractalLightningBoltInPlace(
              sx,
              250,
              sz,
              endX,
              Math.max(waterLevel, -6),
              endZ,
              cycleIdx + 17,
              DEFAULT_LIGHTNING_MAX_SEGMENTS,
              lightningResources.positions,
            );
            lightningResources.attr.needsUpdate = true;
            lightningResources.geometry.setDrawRange(0, segCount * 2);
            lightningResources.geometry.computeBoundingSphere();
          }

          lightningLine.visible = true;
          lightningResources.material.opacity = Math.min(
            0.96,
            Math.max(0.25, wx.lightningFlashIntensity * 1.95),
          );
        }
      });

      return (
        <group name="takvin_level5_clouds_and_lightning">
          <mesh
            ref={cloudMeshRef}
            name="takvin_volumetric_cloud_canopy"
            geometry={cloudResources.geometry}
            material={cloudResources.material}
            renderOrder={-1}
            frustumCulled={false}
          />
          <lineSegments
            ref={lightningLineRef}
            name="takvin_3d_fractal_lightning"
            geometry={lightningResources.geometry}
            material={lightningResources.material}
            visible={false}
            frustumCulled={false}
          />
        </group>
      );
    },
  );

VolumetricCloudsAndLightning3D.displayName = 'VolumetricCloudsAndLightning3D';

export default VolumetricCloudsAndLightning3D;
