import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  DEFAULT_SHOOTING_STAR_RADIUS,
  DEFAULT_SKY_CENTER_Y,
  DEFAULT_SKY_DOME_RADIUS,
  DEFAULT_STAR_MAX_RADIUS,
  DEFAULT_STAR_MIN_RADIUS,
  MILKY_WAY_NORMAL,
  MILKY_WAY_TANGENT_U,
  MILKY_WAY_TANGENT_V,
  SHOOTING_STAR_POOL_SIZE,
  computeCelestialNightStateInto,
  createCelestialNightState,
  createShootingStarPool,
  generateStarFieldData,
  resolveCelestialQualityConfig,
  stepShootingStarsInPlace,
  writeShootingStarsVerticesInPlace,
} from '../utils/celestialNightSkyEngine';

export interface CelestialNightSkyRuntime {
  nightIntensity: number;
  moonElevationSin: number;
  moonLocalX: number;
  moonLocalY: number;
  moonLocalZ: number;
  isHellMode: boolean;
  isUnderwater: boolean;
  isOrbitalSpace: boolean;
  nesyanPresence: number;
  crisisTension: number;
  spinMultiplier: number;
  lunarPhase: number;
}

export function createCelestialNightSkyRuntime(): CelestialNightSkyRuntime {
  return {
    nightIntensity: 0,
    moonElevationSin: -0.5,
    moonLocalX: -800,
    moonLocalY: -750,
    moonLocalZ: -240,
    isHellMode: false,
    isUnderwater: false,
    isOrbitalSpace: false,
    nesyanPresence: 0,
    crisisTension: 0,
    spinMultiplier: 1,
    lunarPhase: 0.76,
  };
}

export interface CelestialNightSky3DProps {
  seed?: string | number;
  graphicsQuality?: GraphicsQuality | string | null;
  isAutoLite?: boolean;
  prefersReducedMotion: boolean;
  isModalOverlayOpen?: boolean;
  isIranShahrActive?: boolean;
  runtimeRef: React.MutableRefObject<CelestialNightSkyRuntime>;
}

const STAR_VERTEX_SHADER = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;

uniform float uPixelRatio;

varying vec3 vColor;
varying float vPhase;

void main() {
  vColor = aColor;
  vPhase = aPhase;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp((aSize * uPixelRatio * 1550.0) / max(240.0, -mvPos.z), 1.4, 15.0 * uPixelRatio);
  gl_Position = projectionMatrix * mvPos;
}
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform float uTime;
uniform float uOpacity;
uniform float uTwinkleAmp;

varying vec3 vColor;
varying float vPhase;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float d = length(uv);
  if (d > 0.5) discard;

  float core = exp(-d * d * 38.0);
  float halo = pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.52;
  float shape = clamp(core + halo, 0.0, 1.0);

  float twinkleWave = 0.5 + 0.5 * sin(uTime * 1.65 + vPhase * 3.17);
  float twinkle = 1.0 - uTwinkleAmp * 0.28 * twinkleWave;

  float alpha = shape * uOpacity * twinkle;
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(vColor * alpha * 1.15, alpha);
}
`;

const SKY_DOME_VERTEX_SHADER = /* glsl */ `
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform float uTime;
uniform float uSkySpin;
uniform float uMilkyWayOpacity;
uniform float uMoonOpacity;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform vec3 uMoonHaloColor;
uniform float uBloodMoonMix;
uniform float uMoonPhase;
uniform float uIranShahrBoost;
uniform vec3 uMilkyNormal;
uniform vec3 uMilkyU;
uniform vec3 uMilkyV;

varying vec3 vLocalDir;

void main() {
  vec3 dir = normalize(vLocalDir);
  vec3 totalColor = vec3(0.0);

  // 1. Milky Way Band (rendered when enabled on medium/high quality)
  if (uMilkyWayOpacity > 0.004) {
    float cs = cos(-uSkySpin);
    float sn = sin(-uSkySpin);
    vec3 spunDir = vec3(
      dir.x * cs + dir.z * sn,
      dir.y,
      -dir.x * sn + dir.z * cs
    );

    float galLat = dot(spunDir, uMilkyNormal);
    float bandGlow = exp(-galLat * galLat * 14.5);

    if (bandGlow > 0.006) {
      float coreSpine = exp(-galLat * galLat * 54.0);
      float gx = dot(spunDir, uMilkyU);
      float gz = dot(spunDir, uMilkyV);
      float lon = atan(gz, gx);

      float n1 = 0.5 + 0.5 * sin(lon * 3.0 + galLat * 8.0 + cos(lon * 5.0 - galLat * 6.0));
      float n2 = 0.5 + 0.5 * cos(lon * 7.0 - galLat * 13.0 + sin(lon * 11.0 + galLat * 9.0) * 0.65);
      float dustRift = smoothstep(0.35, 0.82, n2) * exp(-galLat * galLat * 95.0);

      vec3 tealNebula = mix(vec3(0.07, 0.42, 0.54), vec3(0.11, 0.66, 0.72), uIranShahrBoost * 0.65);
      vec3 violetNebula = vec3(0.32, 0.24, 0.64);
      vec3 nebula = mix(violetNebula, tealNebula, 0.45 + 0.45 * n1);
      nebula = mix(nebula, vec3(0.55, 0.14, 0.22), uBloodMoonMix * 0.35);

      float density = clamp(bandGlow * (0.48 + 0.52 * n1) + coreSpine * 0.42 - dustRift * 0.30, 0.0, 1.0);
      totalColor += nebula * (density * uMilkyWayOpacity * 0.28);
    }
  }

  // 2. Moon Disc with Lunar Phase, Subtle Maria & Atmospheric Halo
  if (uMoonOpacity > 0.004) {
    vec3 mDir = normalize(uMoonDir);
    float mDot = dot(dir, mDir);

    if (mDot > 0.84) {
      vec3 upRef = abs(mDir.y) > 0.96 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 mRight = normalize(cross(upRef, mDir));
      vec3 mUp = cross(mDir, mRight);

      float angularRadius = 0.036;
      float mx = dot(dir, mRight) / angularRadius;
      float my = dot(dir, mUp) / angularRadius;
      float r = length(vec2(mx, my));

      // Soft outer halo
      float halo = exp(-max(0.0, r - 0.86) * 1.45) * 0.34 + exp(-max(0.0, r - 0.9) * 0.48) * 0.15;
      totalColor += uMoonHaloColor * (halo * uMoonOpacity);

      // Moon sphere disc
      if (r < 1.04) {
        float discMask = 1.0 - smoothstep(0.95, 1.03, r);
        float mz = sqrt(max(0.0, 1.0 - clamp(r * r, 0.0, 1.0)));
        vec3 sphereN = vec3(mx, my, mz);

        float phaseAngle = (1.0 - uMoonPhase) * 2.35 - 0.32;
        vec3 phaseSunDir = normalize(vec3(sin(phaseAngle), 0.22, cos(phaseAngle)));
        float lit = smoothstep(-0.14, 0.20, dot(sphereN, phaseSunDir));

        float maria = 0.86 + 0.14 * (sin(mx * 4.4 + my * 2.7) * cos(my * 5.1 - mx * 3.0));
        float lightFactor = mix(0.10, 1.0, lit);
        totalColor += uMoonColor * (maria * lightFactor * discMask * uMoonOpacity * 1.05);
      }
    }
  }

  float lum = max(totalColor.r, max(totalColor.g, totalColor.b));
  if (lum < 0.003) discard;

  gl_FragColor = vec4(totalColor, clamp(lum, 0.0, 1.0));
}
`;

const SHOOTING_STAR_VERTEX_SHADER = /* glsl */ `
attribute float aAlpha;
attribute float aProgress;
attribute float aSide;

varying float vAlpha;
varying float vProgress;
varying float vSide;

void main() {
  vAlpha = aAlpha;
  vProgress = aProgress;
  vSide = aSide;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHOOTING_STAR_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

varying float vAlpha;
varying float vProgress;
varying float vSide;

void main() {
  if (vAlpha <= 0.004) discard;
  float crossCore = pow(clamp(1.0 - abs(vSide), 0.0, 1.0), 2.1);
  float trail = smoothstep(0.0, 0.85, vProgress) * (0.28 + 0.72 * vProgress);
  float headGlow = smoothstep(0.76, 1.0, vProgress) * 0.55;

  vec3 tailTint = vec3(0.56, 0.86, 1.0);
  vec3 headTint = vec3(1.0, 0.96, 0.84);
  vec3 col = mix(tailTint, headTint, smoothstep(0.45, 1.0, vProgress));

  float intensity = crossCore * (trail + headGlow) * vAlpha;
  if (intensity <= 0.004) discard;

  gl_FragColor = vec4(col * intensity * 1.35, clamp(intensity, 0.0, 1.0));
}
`;

export const CelestialNightSky3D: React.FC<CelestialNightSky3DProps> = React.memo(
  ({
    seed,
    graphicsQuality = 'medium',
    isAutoLite = false,
    prefersReducedMotion,
    isModalOverlayOpen = false,
    isIranShahrActive = false,
    runtimeRef,
  }) => {
    const { gl } = useThree();
    const qualityConfig = useMemo(
      () => resolveCelestialQualityConfig(graphicsQuality, isAutoLite),
      [graphicsQuality, isAutoLite],
    );

    const pointsRef = useRef<THREE.Points | null>(null);
    const skyDomeMeshRef = useRef<THREE.Mesh | null>(null);
    const shootingMeshRef = useRef<THREE.Mesh | null>(null);

    const starSpinRef = useRef(0);
    const nightClockRef = useRef(0);
    const nightStateRef = useRef(createCelestialNightState());
    const shootingPoolRef = useRef(
      createShootingStarPool(seed, DEFAULT_SHOOTING_STAR_RADIUS, DEFAULT_SKY_CENTER_Y),
    );

    useEffect(() => {
      shootingPoolRef.current = createShootingStarPool(
        seed,
        DEFAULT_SHOOTING_STAR_RADIUS,
        DEFAULT_SKY_CENTER_Y,
      );
    }, [seed]);

    // 1. Multi-layer spectral starfield geometry + ShaderMaterial (Draw Call #1)
    const starResources = useMemo(() => {
      const data = generateStarFieldData({
        seed,
        quality: qualityConfig.tier,
        isAutoLite,
        radiusMin: DEFAULT_STAR_MIN_RADIUS,
        radiusMax: DEFAULT_STAR_MAX_RADIUS,
        centerOffsetY: DEFAULT_SKY_CENTER_Y,
      });

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
      geometry.setAttribute('aColor', new THREE.BufferAttribute(data.colors, 3));
      geometry.setAttribute('aSize', new THREE.BufferAttribute(data.sizes, 1));
      geometry.setAttribute('aPhase', new THREE.BufferAttribute(data.phases, 1));
      geometry.computeBoundingSphere();

      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uTwinkleAmp: { value: prefersReducedMotion ? 0 : 1 },
          uPixelRatio: { value: Math.min(2, gl.getPixelRatio?.() ?? 1) },
        },
        vertexShader: STAR_VERTEX_SHADER,
        fragmentShader: STAR_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

      return { geometry, material };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seed, qualityConfig.tier, isAutoLite]);

    useEffect(() => {
      return () => {
        starResources.geometry.dispose();
        starResources.material.dispose();
      };
    }, [starResources]);

    // 2. Unified Milky Way Band + Moon Disc/Phase/Halo Sky Dome (Draw Call #2)
    const skyDomeResources = useMemo(() => {
      const geometry = new THREE.SphereGeometry(DEFAULT_SKY_DOME_RADIUS, 24, 18);
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSkySpin: { value: 0 },
          uMilkyWayOpacity: { value: 0 },
          uMoonOpacity: { value: 0 },
          uMoonDir: { value: new THREE.Vector3(-0.6, 0.5, -0.2).normalize() },
          uMoonColor: { value: new THREE.Color('#e8efff') },
          uMoonHaloColor: { value: new THREE.Color('#93c5fd') },
          uBloodMoonMix: { value: 0 },
          uMoonPhase: { value: 0.76 },
          uIranShahrBoost: { value: 0 },
          uMilkyNormal: {
            value: new THREE.Vector3(
              MILKY_WAY_NORMAL[0],
              MILKY_WAY_NORMAL[1],
              MILKY_WAY_NORMAL[2],
            ),
          },
          uMilkyU: {
            value: new THREE.Vector3(
              MILKY_WAY_TANGENT_U[0],
              MILKY_WAY_TANGENT_U[1],
              MILKY_WAY_TANGENT_U[2],
            ),
          },
          uMilkyV: {
            value: new THREE.Vector3(
              MILKY_WAY_TANGENT_V[0],
              MILKY_WAY_TANGENT_V[1],
              MILKY_WAY_TANGENT_V[2],
            ),
          },
        },
        vertexShader: SKY_DOME_VERTEX_SHADER,
        fragmentShader: SKY_DOME_FRAGMENT_SHADER,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

      return { geometry, material };
    }, []);

    useEffect(() => {
      return () => {
        skyDomeResources.geometry.dispose();
        skyDomeResources.material.dispose();
      };
    }, [skyDomeResources]);

    // 3. Shooting Stars 2-slot billboarded streak pool (Draw Call #3)
    const shootingResources = useMemo(() => {
      const vertexCount = SHOOTING_STAR_POOL_SIZE * 4;
      const positions = new Float32Array(vertexCount * 3);
      const alphas = new Float32Array(vertexCount);
      const progress = new Float32Array(vertexCount);
      const sides = new Float32Array(vertexCount);
      const indices = new Uint16Array(SHOOTING_STAR_POOL_SIZE * 6);

      for (let i = 0; i < SHOOTING_STAR_POOL_SIZE; i += 1) {
        const vBase = i * 4;
        const iBase = i * 6;
        progress[vBase] = 0;
        progress[vBase + 1] = 0;
        progress[vBase + 2] = 1;
        progress[vBase + 3] = 1;

        sides[vBase] = -1;
        sides[vBase + 1] = 1;
        sides[vBase + 2] = 1;
        sides[vBase + 3] = -1;

        indices[iBase] = vBase;
        indices[iBase + 1] = vBase + 1;
        indices[iBase + 2] = vBase + 2;
        indices[iBase + 3] = vBase;
        indices[iBase + 4] = vBase + 2;
        indices[iBase + 5] = vBase + 3;
      }

      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const alphaAttr = new THREE.BufferAttribute(alphas, 1);
      alphaAttr.setUsage(THREE.DynamicDrawUsage);

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', posAttr);
      geometry.setAttribute('aAlpha', alphaAttr);
      geometry.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
      geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));

      const material = new THREE.ShaderMaterial({
        vertexShader: SHOOTING_STAR_VERTEX_SHADER,
        fragmentShader: SHOOTING_STAR_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

      return { geometry, material, positions, alphas, posAttr, alphaAttr };
    }, []);

    useEffect(() => {
      return () => {
        shootingResources.geometry.dispose();
        shootingResources.material.dispose();
      };
    }, [shootingResources]);

    useFrame((state, delta) => {
      if (isModalOverlayOpen) return;

      const rt = runtimeRef.current;
      const safeDt =
        typeof delta === 'number' && Number.isFinite(delta) && delta > 0
          ? Math.min(0.1, delta)
          : 0.016;

      const nightState = computeCelestialNightStateInto(
        {
          nightIntensity: rt.nightIntensity,
          moonElevationSin: rt.moonElevationSin,
          quality: qualityConfig.tier,
          isAutoLite,
          prefersReducedMotion,
          isHellMode: rt.isHellMode,
          isUnderwater: rt.isUnderwater,
          isOrbitalSpace: rt.isOrbitalSpace,
          isModalOverlayOpen,
          isIranShahrActive,
          nesyanPresence: rt.nesyanPresence,
          crisisTension: rt.crisisTension,
          lunarPhase: rt.lunarPhase,
        },
        nightStateRef.current,
      );

      if (!prefersReducedMotion) {
        nightClockRef.current += safeDt;
        const spinRate =
          0.006 *
          (typeof rt.spinMultiplier === 'number' && Number.isFinite(rt.spinMultiplier)
            ? rt.spinMultiplier
            : 1);
        starSpinRef.current = (starSpinRef.current + safeDt * spinRate) % (Math.PI * 2);
      }

      // 1. Update Stars (Draw Call #1)
      const pts = pointsRef.current;
      if (pts) {
        pts.rotation.y = starSpinRef.current;
        pts.visible = nightState.starOpacity > 0.015;
      }
      const starU = starResources.material.uniforms;
      starU.uTime.value = nightClockRef.current;
      starU.uOpacity.value = nightState.starOpacity;
      starU.uTwinkleAmp.value = nightState.twinkleSpeed;
      starU.uPixelRatio.value = Math.min(2, gl.getPixelRatio?.() ?? 1);

      // 2. Update Milky Way Band & Moon Sky Dome (Draw Call #2)
      const dome = skyDomeMeshRef.current;
      const showDome = nightState.milkyWayOpacity > 0.008 || nightState.moonOpacity > 0.008;
      if (dome) {
        dome.visible = showDome;
      }
      if (showDome) {
        const domeU = skyDomeResources.material.uniforms;
        domeU.uTime.value = nightClockRef.current;
        domeU.uSkySpin.value = starSpinRef.current;
        domeU.uMilkyWayOpacity.value = nightState.milkyWayOpacity;
        domeU.uMoonOpacity.value = nightState.moonOpacity;
        domeU.uBloodMoonMix.value = nightState.bloodMoonMix;
        domeU.uMoonPhase.value = nightState.moonPhase;
        domeU.uIranShahrBoost.value = nightState.iranShahrBoost;

        const mx = Number.isFinite(rt.moonLocalX) ? rt.moonLocalX : -800;
        const my = Number.isFinite(rt.moonLocalY) ? rt.moonLocalY : 400;
        const mz = Number.isFinite(rt.moonLocalZ) ? rt.moonLocalZ : -240;
        const mLen = Math.hypot(mx, my, mz) || 1;
        domeU.uMoonDir.value.set(mx / mLen, my / mLen, mz / mLen);
        domeU.uMoonColor.value.setRGB(
          nightState.moonColorR,
          nightState.moonColorG,
          nightState.moonColorB,
        );
        domeU.uMoonHaloColor.value.setRGB(
          nightState.moonHaloColorR,
          nightState.moonHaloColorG,
          nightState.moonHaloColorB,
        );
      }

      // 3. Step & Render Shooting Stars Pool (Draw Call #3)
      const activeMeteors = stepShootingStarsInPlace(shootingPoolRef.current, {
        dtSeconds: safeDt,
        nightIntensity: rt.nightIntensity,
        quality: qualityConfig.tier,
        isAutoLite,
        prefersReducedMotion,
        isHellMode: rt.isHellMode,
        isUnderwater: rt.isUnderwater,
        isModalOverlayOpen,
      });

      const shootMesh = shootingMeshRef.current;
      if (shootMesh) {
        const showMeteors = activeMeteors > 0 && nightState.shootingStarsAllowed;
        shootMesh.visible = showMeteors;
        if (showMeteors) {
          const parentPos = shootMesh.parent?.position;
          const camLocalX = state.camera.position.x - (parentPos ? parentPos.x : 0);
          const camLocalY = state.camera.position.y - (parentPos ? parentPos.y : 0);
          const camLocalZ = state.camera.position.z - (parentPos ? parentPos.z : 0);
          writeShootingStarsVerticesInPlace(
            shootingPoolRef.current,
            camLocalX,
            camLocalY,
            camLocalZ,
            shootingResources.positions,
            shootingResources.alphas,
          );
          shootingResources.posAttr.needsUpdate = true;
          shootingResources.alphaAttr.needsUpdate = true;
        }
      }
    });

    return (
      <group name="celestial_night_sky_3d">
        <points
          ref={pointsRef}
          geometry={starResources.geometry}
          material={starResources.material}
          frustumCulled={false}
          visible={false}
        />
        <mesh
          ref={skyDomeMeshRef}
          geometry={skyDomeResources.geometry}
          material={skyDomeResources.material}
          frustumCulled={false}
          visible={false}
        />
        <mesh
          ref={shootingMeshRef}
          geometry={shootingResources.geometry}
          material={shootingResources.material}
          frustumCulled={false}
          visible={false}
        />
      </group>
    );
  },
);

CelestialNightSky3D.displayName = 'CelestialNightSky3D';
export default CelestialNightSky3D;
