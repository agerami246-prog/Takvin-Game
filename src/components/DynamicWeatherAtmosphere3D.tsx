import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  WEATHER_PARTICLE_CAP_HIGH,
  type MutableDynamicWeatherState,
} from '../utils/dynamicWeatherStateEngine';

export interface DynamicWeatherAtmosphere3DProps {
  weatherStateRef: React.MutableRefObject<MutableDynamicWeatherState>;
  focusTargetRef: React.MutableRefObject<{ x: number; z: number }>;
  prefersReducedMotion: boolean;
  nightIntensityRef: React.MutableRefObject<number>;
  isModalOverlayOpen?: boolean;
  isHellModeActive?: boolean;
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const PRECIP_VERTEX_SHADER = /* glsl */ `
attribute float aPhase;
attribute float aSpeedScale;
attribute float aSizeScale;

uniform float uTime;
uniform vec3 uFocusPos;
uniform vec3 uSpan;
uniform float uRainWeight;
uniform float uSnowWeight;
uniform float uSandWeight;
uniform float uStormWeight;
uniform float uPixelRatio;

varying float vPhase;
varying float vEdgeFade;
varying float vSnowSpin;

void main() {
  float totalW = max(0.0001, uRainWeight + uSnowWeight + uSandWeight);
  float wRain = uRainWeight / totalW;
  float wSnow = uSnowWeight / totalW;
  float wSand = uSandWeight / totalW;

  // Base normalized seed in [-0.5, 0.5] x [0, 1] x [-0.5, 0.5]
  vec3 seed = position;

  // 1. Rain kinematics: brisk diagonal fall
  vec3 rainVel = vec3(
    (11.0 + uStormWeight * 8.5) * aSpeedScale,
    -(46.0 + uStormWeight * 22.0) * aSpeedScale,
    4.5 * aSpeedScale
  );
  vec3 rainLocal = seed * uSpan + rainVel * uTime;

  // 2. Snow kinematics: gentle drift & sinusoidal flutter
  vec3 snowLocal = vec3(
    seed.x * uSpan.x + uTime * (1.8 * aSpeedScale) + sin(uTime * 1.15 + aPhase) * 4.6,
    seed.y * uSpan.y - uTime * (7.2 * aSpeedScale),
    seed.z * uSpan.z + cos(uTime * 0.92 + aPhase * 1.3) * 4.6
  );

  // 3. Sandstorm kinematics: strong horizontal desert gust
  vec3 sandLocal = vec3(
    seed.x * uSpan.x + uTime * (38.0 * aSpeedScale),
    seed.y * uSpan.y - uTime * (2.4 * aSpeedScale) + sin(uTime * 2.2 + aPhase) * 2.6,
    seed.z * uSpan.z + uTime * (14.5 * aSpeedScale) + cos(uTime * 1.8 + aPhase) * 3.2
  );

  vec3 blendedLocal = rainLocal * wRain + snowLocal * wSnow + sandLocal * wSand;

  // Wrap smoothly inside volume centered on focus target
  vec3 halfSpan = vec3(uSpan.x * 0.5, 0.0, uSpan.z * 0.5);
  vec3 wrapped;
  wrapped.x = mod(blendedLocal.x + halfSpan.x, uSpan.x) - halfSpan.x;
  wrapped.y = mod(blendedLocal.y, uSpan.y);
  wrapped.z = mod(blendedLocal.z + halfSpan.z, uSpan.z) - halfSpan.z;

  vec3 worldPos = vec3(
    uFocusPos.x + wrapped.x,
    uFocusPos.y + wrapped.y - 4.0,
    uFocusPos.z + wrapped.z
  );

  // Soft spatial envelope near top/bottom and outer XZ perimeter
  float yNorm = clamp(wrapped.y / max(1.0, uSpan.y), 0.0, 1.0);
  float yFade = smoothstep(0.0, 0.14, yNorm) * (1.0 - smoothstep(0.84, 1.0, yNorm));
  float rNorm = length(wrapped.xz / max(vec2(1.0), uSpan.xz * 0.5));
  float rFade = 1.0 - smoothstep(0.65, 1.02, rNorm);
  vEdgeFade = clamp(yFade * rFade, 0.0, 1.0);

  vPhase = aPhase;
  vSnowSpin = uTime * (0.9 + 0.4 * aSpeedScale) + aPhase;

  vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
  float modeBaseSize = wRain * 18.0 + wSnow * 10.5 + wSand * 9.0;
  float distScale = 230.0 / max(28.0, -mvPos.z);
  gl_PointSize = clamp(modeBaseSize * aSizeScale * uPixelRatio * distScale, 2.0, 28.0 * uPixelRatio);
  gl_Position = projectionMatrix * mvPos;
}
`;

const PRECIP_FRAGMENT_SHADER = /* glsl */ `
uniform float uRainWeight;
uniform float uSnowWeight;
uniform float uSandWeight;
uniform float uStormWeight;

varying float vPhase;
varying float vEdgeFade;
varying float vSnowSpin;

void main() {
  float masterWeight = clamp(uRainWeight + uSnowWeight + uSandWeight, 0.0, 1.0);
  if (masterWeight <= 0.008 || vEdgeFade <= 0.01) discard;

  float totalW = max(0.0001, uRainWeight + uSnowWeight + uSandWeight);
  float wRain = uRainWeight / totalW;
  float wSnow = uSnowWeight / totalW;
  float wSand = uSandWeight / totalW;

  vec2 uv = gl_PointCoord - vec2(0.5);

  // 1. Slanted thin rain streak
  float ca = 0.968;
  float sa = 0.250;
  vec2 ruv = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
  float rainStreak = exp(-abs(ruv.x) * 28.0) * smoothstep(0.5, 0.1, abs(ruv.y));
  vec3 rainCol = mix(vec3(0.70, 0.87, 1.0), vec3(0.84, 0.93, 1.0), uStormWeight * 0.55);

  // 2. Soft rotating snowflake
  float cs = cos(vSnowSpin);
  float ss = sin(vSnowSpin);
  vec2 fuv = vec2(uv.x * cs - uv.y * ss, uv.x * ss + uv.y * cs);
  float dist = length(uv);
  float snowAngle = atan(fuv.y, fuv.x);
  float crystalArm = 0.82 + 0.18 * cos(snowAngle * 6.0);
  float snowFlake = smoothstep(0.46 * crystalArm, 0.06, dist);
  vec3 snowCol = vec3(0.95, 0.98, 1.0);

  // 3. Horizontal wind-driven orange-gold sandstorm grain
  vec2 suv = vec2(uv.x * 0.85, uv.y * 2.1);
  float sandDist = length(suv);
  float sandGrain = smoothstep(0.46, 0.04, sandDist) * (0.72 + 0.28 * sin(vPhase + uv.x * 8.0));
  vec3 sandCol = mix(vec3(0.93, 0.62, 0.28), vec3(0.98, 0.78, 0.42), fract(vPhase * 0.37));

  float shapeAlpha = rainStreak * wRain + snowFlake * wSnow + sandGrain * wSand;
  vec3 color = rainCol * wRain + snowCol * wSnow + sandCol * wSand;

  float modeOpacity = wRain * (0.58 + uStormWeight * 0.16) + wSnow * 0.80 + wSand * 0.72;
  float finalAlpha = clamp(shapeAlpha * masterWeight * modeOpacity * vEdgeFade, 0.0, 0.88);
  if (finalAlpha < 0.01) discard;

  gl_FragColor = vec4(color, finalAlpha);
}
`;

const AURORA_VERTEX_SHADER = /* glsl */ `
uniform float uTime;

varying vec2 vUv;
varying float vCurtainFold;

void main() {
  vUv = uv;
  vec3 pos = position;

  float waveA = sin(uv.x * 14.0 + uTime * 0.36);
  float waveB = cos(uv.x * 23.0 - uTime * 0.24 + uv.y * 2.5);
  float ripple = (waveA * 0.65 + waveB * 0.35) * (0.35 + uv.y * 0.65);
  pos.x += ripple * 36.0;
  pos.z += sin(uv.x * 9.0 - uTime * 0.28) * 28.0 * (0.4 + uv.y * 0.6);

  vCurtainFold = 0.5 + 0.5 * waveA;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uAuroraWeight;
uniform float uNightIntensity;

varying vec2 vUv;
varying float vCurtainFold;

void main() {
  if (uAuroraWeight <= 0.015 || uNightIntensity <= 0.15) discard;

  // Smooth fade at both horizontal ends and vertical bottom/top so no hard geometry seams show
  float horizFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
  float vertBase = smoothstep(0.0, 0.24, vUv.y);
  float vertTop = 1.0 - smoothstep(0.42, 1.0, vUv.y);
  float verticalFade = vertBase * vertTop;

  // Multi-band vertical aurora curtain rays
  float rayA = 0.5 + 0.5 * sin(vUv.x * 46.0 + uTime * 0.55 + sin(vUv.x * 11.0 - uTime * 0.22) * 2.4);
  float rayB = 0.5 + 0.5 * cos(vUv.x * 78.0 - uTime * 0.38 + vUv.y * 3.2);
  float ribbon = smoothstep(0.18, 0.92, mix(rayA, rayB, 0.42)) * (0.55 + 0.45 * vCurtainFold);

  // Emerald green base -> cyan-teal mid -> mystic violet upper crown
  vec3 emerald = vec3(0.12, 0.92, 0.48);
  vec3 cyanTeal = vec3(0.14, 0.84, 0.92);
  vec3 violet = vec3(0.62, 0.34, 0.96);

  vec3 gradCol = mix(emerald, cyanTeal, smoothstep(0.12, 0.56, vUv.y));
  gradCol = mix(gradCol, violet, smoothstep(0.52, 0.94, vUv.y));

  float nightMask = smoothstep(0.25, 0.85, uNightIntensity);
  float alpha = clamp(horizFade * verticalFade * ribbon * uAuroraWeight * nightMask * 0.62, 0.0, 0.72);
  if (alpha < 0.006) discard;

  gl_FragColor = vec4(gradCol * (1.05 + 0.35 * rayA) * alpha, alpha);
}
`;

export const DynamicWeatherAtmosphere3D: React.FC<DynamicWeatherAtmosphere3DProps> = React.memo(
  ({
    weatherStateRef,
    focusTargetRef,
    prefersReducedMotion,
    nightIntensityRef,
    isModalOverlayOpen = false,
    isHellModeActive = false,
  }) => {
    const { gl } = useThree();
    const pointsRef = useRef<THREE.Points | null>(null);
    const auroraMeshRef = useRef<THREE.Mesh | null>(null);

    // Draw Call #1: Unified GPU-animated precipitation Points ShaderMaterial
    const precipResources = useMemo(() => {
      const count = WEATHER_PARTICLE_CAP_HIGH;
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const speedScales = new Float32Array(count);
      const sizeScales = new Float32Array(count);

      for (let i = 0; i < count; i += 1) {
        positions[i * 3] = deterministicHash(i * 13 + 1) - 0.5;
        positions[i * 3 + 1] = deterministicHash(i * 19 + 3);
        positions[i * 3 + 2] = deterministicHash(i * 29 + 7) - 0.5;
        phases[i] = deterministicHash(i * 41 + 11) * Math.PI * 2;
        speedScales[i] = 0.78 + deterministicHash(i * 47 + 13) * 0.48;
        sizeScales[i] = 0.75 + deterministicHash(i * 53 + 17) * 0.6;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geometry.setAttribute('aSpeedScale', new THREE.BufferAttribute(speedScales, 1));
      geometry.setAttribute('aSizeScale', new THREE.BufferAttribute(sizeScales, 1));
      geometry.setDrawRange(0, 0);
      geometry.computeBoundingSphere();

      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFocusPos: { value: new THREE.Vector3(0, 0, 600) },
          uSpan: { value: new THREE.Vector3(210, 82, 210) },
          uRainWeight: { value: 0 },
          uSnowWeight: { value: 0 },
          uSandWeight: { value: 0 },
          uStormWeight: { value: 0 },
          uPixelRatio: { value: 1 },
        },
        vertexShader: PRECIP_VERTEX_SHADER,
        fragmentShader: PRECIP_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        fog: false,
      });

      return { geometry, material };
    }, []);

    // Draw Call #2: Lightweight Northern Sky Aurora Borealis Shader Ribbon
    const auroraResources = useMemo(() => {
      const geometry = new THREE.CylinderGeometry(
        940,
        1020,
        290,
        48,
        8,
        true,
        Math.PI * 0.38,
        Math.PI * 1.24,
      );
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAuroraWeight: { value: 0 },
          uNightIntensity: { value: 0 },
        },
        vertexShader: AURORA_VERTEX_SHADER,
        fragmentShader: AURORA_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });

      return { geometry, material };
    }, []);

    useEffect(() => {
      return () => {
        precipResources.geometry.dispose();
        precipResources.material.dispose();
      };
    }, [precipResources]);

    useEffect(() => {
      return () => {
        auroraResources.geometry.dispose();
        auroraResources.material.dispose();
      };
    }, [auroraResources]);

    useFrame(() => {
      const ws = weatherStateRef.current;
      const points = pointsRef.current;
      const aurora = auroraMeshRef.current;

      const hardHide = isHellModeActive || isModalOverlayOpen || ws.isSuppressed;

      if (points) {
        const showPrecip =
          !hardHide &&
          !prefersReducedMotion &&
          ws.activeParticleCount > 0 &&
          ws.rainWeight + ws.snowWeight + ws.sandstormWeight > 0.01;

        points.visible = showPrecip;
        if (showPrecip) {
          precipResources.geometry.setDrawRange(0, ws.activeParticleCount);
          const u = precipResources.material.uniforms;
          u.uTime.value = ws.animTime;
          u.uFocusPos.value.set(
            focusTargetRef.current.x,
            -4,
            focusTargetRef.current.z,
          );
          u.uRainWeight.value = ws.rainWeight;
          u.uSnowWeight.value = ws.snowWeight;
          u.uSandWeight.value = ws.sandstormWeight;
          u.uStormWeight.value = ws.stormWeight;
          u.uPixelRatio.value = Math.min(2, gl.getPixelRatio?.() ?? 1);
        } else {
          precipResources.geometry.setDrawRange(0, 0);
        }
      }

      if (aurora) {
        const showAurora = !hardHide && ws.auroraEnabled && ws.auroraWeight > 0.02;
        aurora.visible = showAurora;
        if (showAurora) {
          aurora.position.set(focusTargetRef.current.x, 240, focusTargetRef.current.z);
          const au = auroraResources.material.uniforms;
          au.uTime.value = ws.auroraTime;
          au.uAuroraWeight.value = ws.auroraWeight;
          au.uNightIntensity.value = nightIntensityRef.current;
        }
      }
    });

    return (
      <group name="dynamic_weather_atmosphere_3d">
        <points
          ref={pointsRef}
          geometry={precipResources.geometry}
          material={precipResources.material}
          frustumCulled={false}
          visible={false}
          renderOrder={4}
        />
        <mesh
          ref={auroraMeshRef}
          geometry={auroraResources.geometry}
          material={auroraResources.material}
          frustumCulled={false}
          visible={false}
          renderOrder={3}
        />
      </group>
    );
  },
);

DynamicWeatherAtmosphere3D.displayName = 'DynamicWeatherAtmosphere3D';
export default DynamicWeatherAtmosphere3D;
