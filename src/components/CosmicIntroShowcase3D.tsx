import { shouldBypassSecondaryWebGLCanvas } from '../utils/platformRuntime';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import {
  INTRO_DURATION_SEC,
  getIntroSceneAtTime,
  type IntroSceneFrame,
  type IntroSceneId,
} from '../utils/gameModesIntroEngine';

export const COSMIC_INTRO_DURATION_SEC = INTRO_DURATION_SEC;
const VISUAL_CYCLE_DURATION_SEC = 24;
const PLANET_RADIUS = 1.42;

export interface CosmicIntroActMeta {
  readonly index: number;
  readonly id: IntroSceneId;
  readonly label: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly accentColor: string;
}

export const COSMIC_INTRO_ACTS: readonly CosmicIntroActMeta[] = [
  {
    index: 0,
    id: 'creation',
    label: getIntroSceneAtTime(0).titleFa,
    startSec: 0,
    endSec: 3,
    accentColor: '#fb923c',
  },
  {
    index: 1,
    id: 'evolution',
    label: getIntroSceneAtTime(3).titleFa,
    startSec: 3,
    endSec: 7,
    accentColor: '#34d399',
  },
  {
    index: 2,
    id: 'destruction',
    label: getIntroSceneAtTime(7).titleFa,
    startSec: 7,
    endSec: 9,
    accentColor: '#f43f5e',
  },
  {
    index: 3,
    id: 'rebirth',
    label: getIntroSceneAtTime(9).titleFa,
    startSec: 9,
    endSec: 10,
    accentColor: '#fbbf24',
  },
] as const;

export function mapIntroSecToVisualTime(elapsedSec: number): number {
  const s = Math.max(0, Math.min(INTRO_DURATION_SEC, Number.isFinite(elapsedSec) ? elapsedSec : 0));
  if (s < 3) {
    return (s / 3) * 6;
  }
  if (s < 7) {
    return 6 + ((s - 3) / 4) * 12;
  }
  if (s < 9) {
    return 18 + ((s - 7) / 2) * 3.6;
  }
  return 21.6 + ((s - 9) / 1) * 2.4;
}

export interface CosmicIntroShowcase3DProps {
  /** Whether the underlying game/onboarding data has finished loading so entry is instant */
  isReadyToEnter?: boolean;
  /** Label override for the primary enter button (defaults to "ورود به جهان") */
  enterLabel?: string;
  /** Called when the 10-second intro completes automatically or when the player clicks Skip/Enter */
  onEnter?: () => void;
}

// ---------------------------------------------------------------------------
// Module-scoped scratch math objects (Zero GC inside useFrame)
// ---------------------------------------------------------------------------
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _eulerA = new THREE.Euler();
const _mat4 = new THREE.Matrix4();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _lookOrigin = new THREE.Vector3(0, 0, 0);

const _moltenHaloCol = new THREE.Color('#fb923c');
const _oceanHaloCol = new THREE.Color('#38bdf8');
const _daoHaloCol = new THREE.Color('#fbbf24');
const _voidHaloCol = new THREE.Color('#e11d48');
const _crimsonShardCol = new THREE.Color('#dc2626');
const _goldShardCol = new THREE.Color('#fde68a');
const _warmLightCol = new THREE.Color('#ffedd5');
const _crimsonLightCol = new THREE.Color('#fda4af');
const _goldLightCol = new THREE.Color('#fde047');

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Deterministic continent elevation matched between TypeScript (for placing city light beacons)
 * and GLSL (for rendering oceans, emerald land, and mountain ridges).
 */
function sampleContinentElevation(nx: number, ny: number, nz: number): number {
  const f1 =
    Math.sin(nx * 2.55 + 0.45) *
    Math.cos(ny * 2.35 - 0.35) *
    Math.sin(nz * 2.65 + 1.15);
  const f2 =
    Math.sin(nx * 5.1 - nz * 3.4 + 1.2) *
    Math.cos(ny * 4.7 + nx * 2.0) *
    0.48;
  const f3 =
    (1 - Math.abs(Math.sin(nx * 8.1 + ny * 6.3 - nz * 5.4))) * 0.28 - 0.12;
  return f1 * 0.62 + f2 * 0.34 + f3 * 0.24;
}

let cachedSoftwareGl: boolean | null = null;

function detectWebGLSupport(): { canRender: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { canRender: false, isSoftwareGl: true };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { canRender: false, isSoftwareGl: true };
    }
    if (cachedSoftwareGl === null) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? '');
      cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { canRender: true, isSoftwareGl: cachedSoftwareGl };
  } catch {
    return { canRender: false, isSoftwareGl: true };
  }
}

class CosmicWebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const StudioEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.65;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};

// Lightweight shared GLSL procedural noise (3 octaves, mobile-friendly)
const GLSL_COSMIC_NOISE = `
  float continentElev(vec3 n) {
    float f1 = sin(n.x * 2.55 + 0.45) * cos(n.y * 2.35 - 0.35) * sin(n.z * 2.65 + 1.15);
    float f2 = sin(n.x * 5.1 - n.z * 3.4 + 1.2) * cos(n.y * 4.7 + n.x * 2.0) * 0.48;
    float f3 = (1.0 - abs(sin(n.x * 8.1 + n.y * 6.3 - n.z * 5.4))) * 0.28 - 0.12;
    return f1 * 0.62 + f2 * 0.34 + f3 * 0.24;
  }

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i);
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 3; i++) {
      v += a * noise3(p);
      p = p * 2.08 + vec3(1.7, 5.3, 3.1);
      a *= 0.5;
    }
    return v;
  }
`;

interface CosmicLifecycleSceneProps {
  prefersReducedMotion: boolean;
  elapsedSecRef: React.MutableRefObject<number>;
  segmentFillRefs: React.MutableRefObject<Array<HTMLDivElement | null>>;
}

const CosmicLifecycleScene: React.FC<CosmicLifecycleSceneProps> = ({
  prefersReducedMotion,
  elapsedSecRef,
  segmentFillRefs,
}) => {
  const { camera } = useThree();

  // Scene refs
  const starPointsRef = useRef<THREE.Points>(null);
  const planetGroupRef = useRef<THREE.Group>(null);
  const planetMeshRef = useRef<THREE.Mesh>(null);
  const cloudMeshRef = useRef<THREE.Mesh>(null);
  const haloMeshRef = useRef<THREE.Mesh>(null);
  const coreSeedRef = useRef<THREE.Mesh>(null);
  const seedGlowRef = useRef<THREE.Mesh>(null);
  const dustInstancedRef = useRef<THREE.InstancedMesh>(null);
  const cityInstancedRef = useRef<THREE.InstancedMesh>(null);
  const satellitesInstancedRef = useRef<THREE.InstancedMesh>(null);
  const shardsInstancedRef = useRef<THREE.InstancedMesh>(null);
  const daoGroupRef = useRef<THREE.Group>(null);
  const daoInnerRingRef = useRef<THREE.Mesh>(null);
  const daoBandRingRef = useRef<THREE.Mesh>(null);
  const daoOuterRingRef = useRef<THREE.Group>(null);
  const corePointLightRef = useRef<THREE.PointLight>(null);

  // -------------------------------------------------------------------------
  // 1. Subtle Parallax Starfield (single Points draw call)
  // -------------------------------------------------------------------------
  const starCount = 480;
  const starGeometry = useMemo(() => {
    const rand = createSeededRandom(140301);
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const cCool = new THREE.Color('#bae6fd');
    const cWarm = new THREE.Color('#fef3c7');
    const cWhite = new THREE.Color('#f8fafc');
    const tmp = new THREE.Color();

    for (let i = 0; i < starCount; i += 1) {
      const r = 14 + rand() * 24;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const pick = i % 5;
      tmp.copy(pick === 0 ? cWarm : pick % 2 === 0 ? cCool : cWhite);
      const brightness = 0.55 + rand() * 0.45;
      colors[i * 3] = tmp.r * brightness;
      colors[i * 3 + 1] = tmp.g * brightness;
      colors[i * 3 + 2] = tmp.b * brightness;
      sizes[i] = 0.65 + rand() * 1.15;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, []);

  const starMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: `
          attribute float aSize;
          varying vec3 vColor;
          varying float vPhase;
          void main() {
            vColor = color;
            vPhase = position.x * 0.7 + position.y * 1.1;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp((34.0 * aSize) / max(1.0, -mvPos.z), 1.5, 6.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vColor;
          varying float vPhase;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float soft = pow(1.0 - d * 2.0, 1.8);
            float twinkle = 0.78 + 0.22 * sin(uTime * 1.8 + vPhase);
            gl_FragColor = vec4(vColor * twinkle, soft * 0.9);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      }),
    [],
  );

  // -------------------------------------------------------------------------
  // 2. Unified Procedural Planet Shader (Molten -> Oceans/Life -> Cities -> Collapse)
  // -------------------------------------------------------------------------
  const planetGeometry = useMemo(() => new THREE.SphereGeometry(PLANET_RADIUS, 48, 36), []);
  const planetMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMolten: { value: 1.0 },
          uOcean: { value: 0.0 },
          uLife: { value: 0.0 },
          uCityLights: { value: 0.0 },
          uFissure: { value: 0.0 },
          uDissolve: { value: 0.0 },
          uSunDir: { value: new THREE.Vector3(0.68, 0.45, 0.58).normalize() },
        },
        vertexShader: `
          uniform float uTime;
          uniform float uMolten;
          uniform float uOcean;
          uniform float uFissure;
          varying vec3 vDir;
          varying float vElev;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          ${GLSL_COSMIC_NOISE}

          void main() {
            vec3 n = normalize(position);
            vDir = n;
            float elev = continentElev(n);
            vElev = elev;

            float moltenPulse = sin(uTime * 3.1 + elev * 8.0) * 0.022 * uMolten;
            float landLift = max(0.0, elev) * 0.09 * (1.0 - uMolten * 0.55);
            float crackShift = (fbm3(n * 5.2) - 0.5) * 0.04 * uFissure;
            vec3 displaced = n * (${PLANET_RADIUS.toFixed(3)} + landLift + moltenPulse + crackShift);

            vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
            vWorldNormal = normalize((modelMatrix * vec4(n, 0.0)).xyz);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uMolten;
          uniform float uOcean;
          uniform float uLife;
          uniform float uCityLights;
          uniform float uFissure;
          uniform float uDissolve;
          uniform vec3 uSunDir;

          varying vec3 vDir;
          varying float vElev;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          ${GLSL_COSMIC_NOISE}

          void main() {
            vec3 dir = normalize(vDir);
            vec3 N = normalize(vWorldNormal);
            vec3 V = normalize(vViewDir);
            vec3 L = normalize(uSunDir);

            float detail = fbm3(dir * 7.5 + vec3(0.0, 0.15, 0.0));
            float lavaWave = fbm3(dir * 4.4 + vec3(uTime * 0.25, -uTime * 0.18, uTime * 0.22));
            float veins = smoothstep(0.32, 0.74, lavaWave * 0.75 + detail * 0.35);

            // Dissolve mask for late Act 4 collapse into shards & seed
            float shatterNoise = fbm3(dir * 5.6 + vec3(2.1));
            if (uDissolve > 0.01 && shatterNoise < uDissolve * 1.08) {
              discard;
            }
            float dissolveRim = uDissolve > 0.01
              ? smoothstep(uDissolve * 1.08 + 0.14, uDissolve * 1.08, shatterNoise)
              : 0.0;

            // --- Act 1: Molten Core & Crust ---
            vec3 darkCrust = vec3(0.11, 0.035, 0.025);
            vec3 magmaOrange = vec3(1.05, 0.36, 0.05);
            vec3 moltenGold = vec3(1.45, 0.92, 0.32);
            vec3 moltenCol = mix(darkCrust, magmaOrange, veins);
            moltenCol = mix(moltenCol, moltenGold, smoothstep(0.62, 0.92, veins));

            // --- Act 2: Oceans & Emerald Continents ---
            float landMask = smoothstep(-0.015, 0.045, vElev);
            float ripple = noise3(dir * 16.0 + vec3(uTime * 0.45, -uTime * 0.25, uTime * 0.32));
            vec3 deepOcean = vec3(0.025, 0.19, 0.48);
            vec3 shallowOcean = vec3(0.08, 0.62, 0.84);
            vec3 oceanCol = mix(deepOcean, shallowOcean, smoothstep(-0.32, 0.01, vElev) * 0.65 + ripple * 0.22);

            vec3 basalt = vec3(0.16, 0.18, 0.23);
            vec3 coastSand = vec3(0.68, 0.61, 0.44);
            vec3 emeraldLush = mix(vec3(0.06, 0.44, 0.24), vec3(0.18, 0.72, 0.38), detail);
            vec3 mountainRock = vec3(0.42, 0.39, 0.36);
            vec3 snowPeak = vec3(0.92, 0.96, 1.0);

            vec3 landCol = mix(basalt, coastSand, smoothstep(0.0, 0.08, vElev) * uLife);
            landCol = mix(landCol, emeraldLush, smoothstep(0.03, 0.14, vElev) * (1.0 - smoothstep(0.28, 0.42, vElev)) * uLife);
            landCol = mix(landCol, mountainRock, smoothstep(0.26, 0.40, vElev) * uLife);
            landCol = mix(landCol, snowPeak, smoothstep(0.38, 0.54, vElev + detail * 0.08) * uLife);

            vec3 cooledBasin = mix(basalt * 0.7, oceanCol, uOcean);
            vec3 livingAlbedo = mix(cooledBasin, landCol, landMask);

            // Lighting for living planet
            float ndotl = dot(N, L);
            float diff = max(ndotl, 0.0);
            float hemi = dot(N, vec3(0.0, 1.0, 0.0)) * 0.5 + 0.5;
            vec3 ambient = mix(vec3(0.05, 0.07, 0.15), vec3(0.18, 0.24, 0.38), hemi);
            vec3 H = normalize(L + V);
            float oceanSpec = pow(max(dot(N, H), 0.0), 42.0) * (1.0 - landMask) * uOcean * 0.85;
            vec3 litLiving = livingAlbedo * (ambient + diff * vec3(1.18, 1.13, 1.04)) + vec3(0.72, 0.94, 1.0) * oceanSpec;

            // Blend Act 1 Molten -> Act 2 Living
            vec3 finalCol = mix(litLiving, moltenCol * (1.02 + 0.12 * sin(uTime * 4.5)), uMolten);

            // --- Act 3: Warm City Light Clusters on Continents ---
            float cityCluster = smoothstep(0.56, 0.78, noise3(dir * 13.5 + vec3(1.2)));
            float cityGrid = smoothstep(0.52, 0.85, noise3(dir * 34.0));
            float cityMask = landMask * (1.0 - smoothstep(0.32, 0.46, vElev)) * cityCluster * (0.45 + 0.55 * cityGrid);
            float nightBoost = mix(0.45, 1.45, smoothstep(0.25, -0.35, ndotl));
            vec3 cityGlow = mix(vec3(1.0, 0.68, 0.22), vec3(1.35, 1.05, 0.52), cityGrid);
            finalCol += cityGlow * cityMask * uCityLights * nightBoost * 1.35;

            // --- Act 4: Crimson & Void Tectonic Fissures ---
            float crackA = 1.0 - smoothstep(0.0, 0.11, abs(fbm3(dir * 4.8 + vec3(0.6)) - 0.5));
            float crackB = 1.0 - smoothstep(0.0, 0.08, abs(fbm3(dir * 10.5 - vec3(uTime * 0.08)) - 0.5));
            float fissureMask = max(crackA, crackB * 0.72);
            float voidChar = smoothstep(0.15, 0.85, uFissure) * 0.72;
            finalCol = mix(finalCol, vec3(0.07, 0.02, 0.12), voidChar * (1.0 - fissureMask * 0.5));
            vec3 crimsonCrack = mix(vec3(0.75, 0.06, 0.32), vec3(1.55, 0.24, 0.35), fissureMask);
            finalCol += crimsonCrack * fissureMask * uFissure * (1.35 + 0.25 * sin(uTime * 7.5));
            finalCol += vec3(1.5, 0.58, 0.22) * dissolveRim * 1.65;

            // Subtle Fresnel rim
            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            vec3 rimTint = mix(vec3(0.22, 0.72, 1.0), vec3(1.0, 0.48, 0.14), uMolten);
            rimTint = mix(rimTint, vec3(0.95, 0.18, 0.42), uFissure);
            finalCol += rimTint * fresnel * 0.42;

            gl_FragColor = vec4(finalCol, 1.0);
          }
        `,
      }),
    [],
  );

  // -------------------------------------------------------------------------
  // 3. Lightweight Cloud Veil & Atmospheric Halo
  // -------------------------------------------------------------------------
  const cloudGeometry = useMemo(() => new THREE.SphereGeometry(PLANET_RADIUS + 0.055, 32, 24), []);
  const cloudMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0.68, 0.45, 0.58).normalize() },
        },
        vertexShader: `
          varying vec3 vDir;
          varying vec3 vWorldNormal;
          void main() {
            vDir = normalize(position);
            vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uSunDir;
          varying vec3 vDir;
          varying vec3 vWorldNormal;
          ${GLSL_COSMIC_NOISE}
          void main() {
            if (uOpacity <= 0.005) discard;
            float c = fbm3(vDir * 3.6 + vec3(uTime * 0.08, 0.02, -uTime * 0.06));
            float alpha = smoothstep(0.49, 0.74, c) * uOpacity;
            if (alpha <= 0.01) discard;
            float lit = 0.45 + 0.65 * max(dot(normalize(vWorldNormal), normalize(uSunDir)), 0.0);
            gl_FragColor = vec4(vec3(0.86, 0.94, 1.0) * lit, alpha * 0.72);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  const haloGeometry = useMemo(() => new THREE.SphereGeometry(PLANET_RADIUS * 1.18, 32, 24), []);
  const haloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0.55 },
          uColor: { value: _moltenHaloCol.clone() },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float rim = pow(max(0.0, 0.68 - dot(vViewDir, -vNormal)), 2.5);
            gl_FragColor = vec4(uColor * 1.28, rim * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  // -------------------------------------------------------------------------
  // 4. Radiant Cosmic Seed Core (Rebirth <-> Genesis seamless anchor)
  // -------------------------------------------------------------------------
  const coreSeedGeometry = useMemo(() => new THREE.IcosahedronGeometry(0.36, 2), []);
  const coreSeedMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#fef9c3',
        transparent: true,
        opacity: 1,
        toneMapped: false,
      }),
    [],
  );
  const seedGlowGeometry = useMemo(() => new THREE.SphereGeometry(0.76, 20, 16), []);
  const seedGlowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0.9 },
          uColor: { value: new THREE.Color('#fbbf24') },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float glow = pow(max(0.0, dot(vViewDir, vNormal)), 1.9);
            gl_FragColor = vec4(uColor * 1.45, glow * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  // -------------------------------------------------------------------------
  // 5. Act 1 & Rebirth: Instanced Swirling Cosmic Dust / Nebula (360 instances)
  // -------------------------------------------------------------------------
  const dustCount = 360;
  const dustGeometry = useMemo(() => new THREE.OctahedronGeometry(0.044, 0), []);
  const dustMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const dustSpecs = useMemo(() => {
    const rand = createSeededRandom(44091);
    const radius = new Float32Array(dustCount);
    const angle = new Float32Array(dustCount);
    const yOffset = new Float32Array(dustCount);
    const speed = new Float32Array(dustCount);
    const baseScale = new Float32Array(dustCount);
    const colors = new Float32Array(dustCount * 3);

    const cGold = new THREE.Color('#fde047');
    const cAmber = new THREE.Color('#fb923c');
    const cCyan = new THREE.Color('#7dd3fc');
    const cRose = new THREE.Color('#fda4af');
    const tmp = new THREE.Color();

    for (let i = 0; i < dustCount; i += 1) {
      const arm = i % 3;
      const u = Math.pow(rand(), 0.72);
      radius[i] = 1.45 + u * 3.9;
      angle[i] = (arm * Math.PI * 2) / 3 + u * 4.4 + (rand() - 0.5) * 0.75;
      yOffset[i] = (rand() - 0.5) * (0.38 + u * 1.35);
      speed[i] = 1.2 + (1 - u) * 1.85;
      baseScale[i] = 0.55 + rand() * 1.05;

      const pick = rand();
      if (pick < 0.42) tmp.copy(cGold);
      else if (pick < 0.74) tmp.copy(cAmber);
      else if (pick < 0.9) tmp.copy(cCyan);
      else tmp.copy(cRose);

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    return { radius, angle, yOffset, speed, baseScale, colors };
  }, []);

  // -------------------------------------------------------------------------
  // 6. Act 3: Instanced Warm City Light Spires on Continents (84 instances)
  // -------------------------------------------------------------------------
  const cityGeometry = useMemo(() => new THREE.BoxGeometry(0.024, 0.068, 0.024), []);
  const cityMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#fde68a',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const citySpecs = useMemo(() => {
    const items: Array<{
      nx: number;
      ny: number;
      nz: number;
      surfaceR: number;
      phase: number;
      heightScale: number;
    }> = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const candidates = 760;

    for (let i = 0; i < candidates && items.length < 84; i += 1) {
      const y = 1 - (i / (candidates - 1)) * 2;
      const rSlice = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const nx = Math.cos(theta) * rSlice;
      const nz = Math.sin(theta) * rSlice;
      const elev = sampleContinentElevation(nx, y, nz);

      if (elev >= 0.055 && elev <= 0.34) {
        const len = Math.hypot(nx, y, nz) || 1;
        const ux = nx / len;
        const uy = y / len;
        const uz = nz / len;
        const surfaceR = PLANET_RADIUS + Math.max(0, elev) * 0.09 + 0.014;
        items.push({
          nx: ux,
          ny: uy,
          nz: uz,
          surfaceR,
          phase: (i * 0.31) % 1,
          heightScale: 0.75 + ((i * 17) % 10) * 0.12,
        });
      }
    }
    return items;
  }, []);

  // -------------------------------------------------------------------------
  // 7. Act 3: Golden Dao Energy Rings & Instanced Orbital Satellites
  // -------------------------------------------------------------------------
  const daoInnerGeo = useMemo(() => new THREE.TorusGeometry(1.94, 0.022, 12, 72), []);
  const daoOuterGeo = useMemo(() => new THREE.TorusGeometry(2.42, 0.015, 10, 80), []);
  const daoBandGeo = useMemo(() => new THREE.RingGeometry(2.02, 2.31, 72), []);
  const daoNodeGeo = useMemo(() => new THREE.OctahedronGeometry(0.055, 0), []);

  const daoMetalMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fde68a',
        emissive: '#d97706',
        emissiveIntensity: 0.9,
        metalness: 0.92,
        roughness: 0.18,
        transparent: true,
        opacity: 0,
      }),
    [],
  );

  const daoBandMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color('#fbbf24') },
        },
        vertexShader: `
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec3 vLocalPos;
          void main() {
            if (uOpacity <= 0.005) discard;
            float r = length(vLocalPos.xy);
            float radial = smoothstep(2.02, 2.09, r) * (1.0 - smoothstep(2.24, 2.31, r));
            float ang = atan(vLocalPos.y, vLocalPos.x);
            float runeArc = smoothstep(0.15, 0.85, sin(ang * 12.0 - uTime * 1.8) * 0.5 + 0.5);
            float fineTrack = smoothstep(0.75, 0.98, abs(sin((r - 2.02) * 34.0)));
            float energy = (0.32 + 0.68 * runeArc) * (0.65 + 0.35 * fineTrack);
            gl_FragColor = vec4(uColor * 1.45, radial * energy * uOpacity * 0.78);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const daoNodeOffsets = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI * 2) / 6;
      pts.push([Math.cos(a) * 2.42, Math.sin(a) * 2.42, 0]);
    }
    return pts;
  }, []);

  const satelliteCount = 16;
  const satelliteGeometry = useMemo(() => new THREE.OctahedronGeometry(0.052, 0), []);
  const satelliteMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 1.4,
        metalness: 0.78,
        roughness: 0.22,
      }),
    [],
  );

  const satelliteSpecs = useMemo(() => {
    const rand = createSeededRandom(88412);
    const orbitRadius = new Float32Array(satelliteCount);
    const speed = new Float32Array(satelliteCount);
    const phase = new Float32Array(satelliteCount);
    const tiltX = new Float32Array(satelliteCount);
    const tiltZ = new Float32Array(satelliteCount);
    const scale = new Float32Array(satelliteCount);

    for (let i = 0; i < satelliteCount; i += 1) {
      orbitRadius[i] = 1.76 + rand() * 0.96;
      speed[i] = (i % 2 === 0 ? 1 : -1) * (0.55 + rand() * 0.65);
      phase[i] = rand() * Math.PI * 2;
      tiltX[i] = (rand() - 0.5) * 1.2;
      tiltZ[i] = (rand() - 0.5) * 1.2;
      scale[i] = 0.65 + rand() * 0.75;
    }
    return { orbitRadius, speed, phase, tiltX, tiltZ, scale };
  }, []);

  // -------------------------------------------------------------------------
  // 8. Act 4: Instanced Fractured Crust Shards (96 instances)
  // -------------------------------------------------------------------------
  const shardCount = 96;
  const shardGeometry = useMemo(() => new THREE.IcosahedronGeometry(0.115, 0), []);
  const shardMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1e1b2e',
        emissive: '#dc2626',
        emissiveIntensity: 1.6,
        roughness: 0.45,
        metalness: 0.35,
        flatShading: true,
      }),
    [],
  );

  const shardSpecs = useMemo(() => {
    const rand = createSeededRandom(99123);
    const nx = new Float32Array(shardCount);
    const ny = new Float32Array(shardCount);
    const nz = new Float32Array(shardCount);
    const drift = new Float32Array(shardCount);
    const spinX = new Float32Array(shardCount);
    const spinY = new Float32Array(shardCount);
    const scale = new Float32Array(shardCount);
    const delay = new Float32Array(shardCount);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < shardCount; i += 1) {
      const y = 1 - (i / (shardCount - 1)) * 2;
      const rSlice = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const vx = Math.cos(theta) * rSlice;
      const vz = Math.sin(theta) * rSlice;
      const len = Math.hypot(vx, y, vz) || 1;
      nx[i] = vx / len;
      ny[i] = y / len;
      nz[i] = vz / len;
      drift[i] = 0.85 + rand() * 1.55;
      spinX[i] = (rand() - 0.5) * 3.4;
      spinY[i] = (rand() - 0.5) * 3.4;
      scale[i] = 0.65 + rand() * 0.9;
      delay[i] = rand() * 0.65;
    }

    return { nx, ny, nz, drift, spinX, spinY, scale, delay };
  }, []);

  // Initialize per-instance colors once (zero allocation in useFrame)
  useEffect(() => {
    const mesh = dustInstancedRef.current;
    if (!mesh) return;
    for (let i = 0; i < dustCount; i += 1) {
      _colorA.setRGB(
        dustSpecs.colors[i * 3],
        dustSpecs.colors[i * 3 + 1],
        dustSpecs.colors[i * 3 + 2],
      );
      mesh.setColorAt(i, _colorA);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [dustSpecs]);

  useEffect(() => {
    const mesh = cityInstancedRef.current;
    if (!mesh) return;
    const cWarm = new THREE.Color('#fbbf24');
    const cBright = new THREE.Color('#fef9c3');
    for (let i = 0; i < citySpecs.length; i += 1) {
      _colorA.copy(cWarm).lerp(cBright, (i * 0.29) % 1);
      mesh.setColorAt(i, _colorA);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [citySpecs]);

  // Dispose procedural GPU resources cleanly on unmount
  useEffect(() => {
    return () => {
      starGeometry.dispose();
      starMaterial.dispose();
      planetGeometry.dispose();
      planetMaterial.dispose();
      cloudGeometry.dispose();
      cloudMaterial.dispose();
      haloGeometry.dispose();
      haloMaterial.dispose();
      coreSeedGeometry.dispose();
      coreSeedMaterial.dispose();
      seedGlowGeometry.dispose();
      seedGlowMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      cityGeometry.dispose();
      cityMaterial.dispose();
      daoInnerGeo.dispose();
      daoOuterGeo.dispose();
      daoBandGeo.dispose();
      daoNodeGeo.dispose();
      daoMetalMaterial.dispose();
      daoBandMaterial.dispose();
      satelliteGeometry.dispose();
      satelliteMaterial.dispose();
      shardGeometry.dispose();
      shardMaterial.dispose();
    };
  }, [
    starGeometry,
    starMaterial,
    planetGeometry,
    planetMaterial,
    cloudGeometry,
    cloudMaterial,
    haloGeometry,
    haloMaterial,
    coreSeedGeometry,
    coreSeedMaterial,
    seedGlowGeometry,
    seedGlowMaterial,
    dustGeometry,
    dustMaterial,
    cityGeometry,
    cityMaterial,
    daoInnerGeo,
    daoOuterGeo,
    daoBandGeo,
    daoNodeGeo,
    daoMetalMaterial,
    daoBandMaterial,
    satelliteGeometry,
    satelliteMaterial,
    shardGeometry,
    shardMaterial,
  ]);

  // -------------------------------------------------------------------------
  // Strictly 10-second 4-scene timeline mapped cleanly onto the 3D visual curves
  // -------------------------------------------------------------------------
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const currentIntroSec = Math.max(0, Math.min(INTRO_DURATION_SEC, elapsedSecRef.current));
    const t = prefersReducedMotion ? 14.5 : mapIntroSecToVisualTime(currentIntroSec);
    const elapsedTotal = state.clock.elapsedTime;
    const loopPhase = (t / VISUAL_CYCLE_DURATION_SEC) * Math.PI * 2;

    // Imperatively update 4-segment progress bar DOM refs (GPU transform, zero React renders)
    const segs = segmentFillRefs.current;
    for (let s = 0; s < COSMIC_INTRO_ACTS.length; s += 1) {
      const el = segs[s];
      if (!el) continue;
      const act = COSMIC_INTRO_ACTS[s];
      const segDuration = Math.max(0.001, act.endSec - act.startSec);
      const ratio = clamp01((currentIntroSec - act.startSec) / segDuration);
      el.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    // -----------------------------------------------------------------------
    // Seamless Act Curves (t = 0.0 and t = 24.0 evaluate identically)
    // -----------------------------------------------------------------------
    // Act 1 (0..6s): Genesis — nebula collapses inward, molten core forms
    const act1Inward = smoothstep(0.0, 5.2, t);
    const planetGrow = smoothstep(0.45, 4.6, t);
    const moltenWeight = 1.0 - smoothstep(5.6, 8.6, t);

    // Act 2 (6..12s): Evolution — oceans fill, emerald life & clouds emerge
    const oceanWeight = smoothstep(6.0, 9.2, t) * (1.0 - smoothstep(18.2, 20.4, t));
    const lifeWeight = smoothstep(7.0, 10.8, t) * (1.0 - smoothstep(18.0, 20.0, t));
    const cloudOpacity = smoothstep(7.6, 11.0, t) * (1.0 - smoothstep(18.0, 19.8, t));

    // Act 3 (12..18s): Ascension — city lights, golden Dao rings & satellites
    const cityWeight = smoothstep(12.0, 14.4, t) * (1.0 - smoothstep(18.0, 19.6, t));
    const daoWeight = smoothstep(12.1, 13.9, t) * (1.0 - smoothstep(18.2, 19.8, t));
    const satWeight = smoothstep(12.4, 14.2, t) * (1.0 - smoothstep(18.1, 19.6, t));

    // Act 4 (18..24s): Collapse & Rebirth — crimson fissures, shards, implosion to seed
    const fissureWeight = smoothstep(18.0, 20.4, t) * (1.0 - smoothstep(22.2, 23.6, t));
    const dissolveWeight = smoothstep(19.3, 21.7, t);
    const implosionCollapse = smoothstep(21.4, 23.6, t);
    const rebirthDeploy = smoothstep(21.6, 24.0, t);

    // Planet body scale (0.2 -> 1.0 in Act 1, holds 1.0 in Acts 2-3, collapses in late Act 4 -> 0.2)
    const planetScale =
      (0.18 + 0.82 * planetGrow) * (1.0 - smoothstep(20.6, 22.8, t) * 0.82);

    // Cosmic Seed visibility (radiant at t=0, absorbed by t=2.8s, reborn at t=21.2..24s)
    const seedAlpha = Math.max(
      1.0 - smoothstep(0.6, 3.0, t),
      smoothstep(20.8, 22.8, t),
    );
    const seedPulse = 1.0 + Math.sin(loopPhase * 6.0) * 0.08;

    // -----------------------------------------------------------------------
    // Camera Orbit (Exact 24s periodic harmonic -> seamless at t=0 & t=24)
    // -----------------------------------------------------------------------
    const camAngle = loopPhase;
    const camDist = 5.05 + 0.42 * Math.cos(loopPhase * 2.0) - 0.35 * Math.sin(loopPhase);
    const camY = 1.08 + 0.44 * Math.sin(loopPhase);
    _vecA.set(Math.sin(camAngle) * camDist, camY, Math.cos(camAngle) * camDist);
    camera.position.lerp(_vecA, prefersReducedMotion ? 1 : 1 - Math.exp(-4.5 * dt));
    camera.lookAt(_lookOrigin);

    // Subtle starfield parallax
    if (starPointsRef.current) {
      starPointsRef.current.rotation.y = -loopPhase * 0.25;
      starPointsRef.current.rotation.x = Math.sin(loopPhase) * 0.08;
    }
    starMaterial.uniforms.uTime.value = elapsedTotal;

    // -----------------------------------------------------------------------
    // Update Planet Shader & Rotation
    // -----------------------------------------------------------------------
    if (planetGroupRef.current) {
      planetGroupRef.current.rotation.y = loopPhase * 2.0;
      planetGroupRef.current.rotation.z = 0.16 * Math.sin(loopPhase);
    }

    if (planetMeshRef.current) {
      const showPlanet = planetScale > 0.2 && dissolveWeight < 0.99;
      planetMeshRef.current.visible = showPlanet;
      planetMeshRef.current.scale.setScalar(planetScale);
    }

    planetMaterial.uniforms.uTime.value = elapsedTotal;
    planetMaterial.uniforms.uMolten.value = moltenWeight;
    planetMaterial.uniforms.uOcean.value = oceanWeight;
    planetMaterial.uniforms.uLife.value = lifeWeight;
    planetMaterial.uniforms.uCityLights.value = cityWeight;
    planetMaterial.uniforms.uFissure.value = fissureWeight;
    planetMaterial.uniforms.uDissolve.value = dissolveWeight;

    // Cloud shell
    if (cloudMeshRef.current) {
      cloudMeshRef.current.visible = cloudOpacity > 0.01;
      cloudMeshRef.current.rotation.y = loopPhase * 2.5;
      cloudMeshRef.current.scale.setScalar(planetScale);
    }
    cloudMaterial.uniforms.uTime.value = elapsedTotal;
    cloudMaterial.uniforms.uOpacity.value = cloudOpacity;

    // Atmospheric Halo color & intensity progression
    if (haloMeshRef.current) {
      haloMeshRef.current.scale.setScalar(Math.max(0.42, planetScale));
      _colorA.copy(_moltenHaloCol).lerp(_oceanHaloCol, smoothstep(5.8, 9.0, t));
      _colorA.lerp(_daoHaloCol, smoothstep(12.2, 15.0, t) * 0.35 * (1.0 - fissureWeight));
      _colorA.lerp(_voidHaloCol, fissureWeight);
      _colorA.lerp(_moltenHaloCol, rebirthDeploy);
      haloMaterial.uniforms.uColor.value.copy(_colorA);
      const haloOp =
        (0.55 + 0.28 * oceanWeight + 0.2 * daoWeight + 0.35 * fissureWeight) *
        (1.0 - smoothstep(21.2, 23.0, t) * 0.45);
      haloMaterial.uniforms.uOpacity.value = haloOp;
    }

    // Cosmic Seed Core & Glow
    if (coreSeedRef.current && seedGlowRef.current) {
      coreSeedRef.current.visible = seedAlpha > 0.01;
      seedGlowRef.current.visible = seedAlpha > 0.01;
      const sScale = (0.72 + 0.32 * seedAlpha) * seedPulse;
      coreSeedRef.current.scale.setScalar(sScale);
      coreSeedRef.current.rotation.y = elapsedTotal * 0.9;
      coreSeedRef.current.rotation.x = elapsedTotal * 0.55;
      coreSeedMaterial.opacity = seedAlpha;

      seedGlowRef.current.scale.setScalar(1.05 + 0.55 * seedAlpha * seedPulse);
      seedGlowMaterial.uniforms.uOpacity.value = seedAlpha * 0.95;
    }

    // Dynamic core point light
    if (corePointLightRef.current) {
      _colorB.copy(_warmLightCol).lerp(_goldLightCol, daoWeight * 0.7).lerp(_crimsonLightCol, fissureWeight);
      corePointLightRef.current.color.copy(_colorB);
      corePointLightRef.current.intensity =
        2.2 + seedAlpha * 3.4 + daoWeight * 1.1 + fissureWeight * 2.4;
    }

    // -----------------------------------------------------------------------
    // Update Instanced Cosmic Dust Vortex (Act 1 inward spiral + Act 4 rebirth)
    // -----------------------------------------------------------------------
    const dustMesh = dustInstancedRef.current;
    if (dustMesh) {
      const showDust = t < 6.4 || t > 21.4;
      dustMesh.visible = showDust;
      if (showDust) {
        const dustAlphaAct1 = 1.0 - smoothstep(4.2, 6.2, t);
        const dustScaleFactor = t < 12.0 ? dustAlphaAct1 : rebirthDeploy;
        for (let i = 0; i < dustCount; i += 1) {
          const baseR = dustSpecs.radius[i];
          const baseA = dustSpecs.angle[i];
          const baseY = dustSpecs.yOffset[i];
          const spd = dustSpecs.speed[i];
          const bScale = dustSpecs.baseScale[i];

          let r: number;
          let ang: number;
          let y: number;
          let s: number;

          if (t < 12.0) {
            // Pull smoothly inward into molten core during Act 1
            const pull = act1Inward * act1Inward;
            r = THREE.MathUtils.lerp(baseR, 0.22, pull);
            ang = baseA + act1Inward * spd * 3.1;
            y = baseY * (1.0 - pull * 0.88);
            s = bScale * dustScaleFactor * (0.45 + 0.55 * (1.0 - pull * 0.55));
          } else {
            // Re-blossom seamlessly from cosmic seed to exact t=0 spiral positions
            const deployEase = rebirthDeploy * rebirthDeploy * (3 - 2 * rebirthDeploy);
            r = THREE.MathUtils.lerp(0.24, baseR, deployEase);
            ang = baseA - (1.0 - deployEase) * spd * 2.2;
            y = baseY * deployEase;
            s = bScale * deployEase;
          }

          _vecA.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
          _eulerA.set(ang * 0.7, ang, i * 0.13);
          _quatA.setFromEuler(_eulerA);
          _vecB.setScalar(s);
          _mat4.compose(_vecA, _quatA, _vecB);
          dustMesh.setMatrixAt(i, _mat4);
        }
        dustMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // -----------------------------------------------------------------------
    // Update Instanced City Light Spires (Act 3 surface glow clusters)
    // -----------------------------------------------------------------------
    const cityMesh = cityInstancedRef.current;
    if (cityMesh) {
      const showCities = cityWeight > 0.01;
      cityMesh.visible = showCities;
      if (showCities) {
        const flicker = 1.0 - smoothstep(18.0, 19.5, t) * (0.5 + 0.5 * Math.sin(elapsedTotal * 24.0));
        for (let i = 0; i < citySpecs.length; i += 1) {
          const item = citySpecs[i];
          const stagger = smoothstep(item.phase * 0.45, item.phase * 0.45 + 0.55, cityWeight);
          const pulse = 0.84 + 0.16 * Math.sin(elapsedTotal * 3.2 + item.phase * 12.0);
          const h = item.heightScale * stagger * pulse * flicker;

          _vecC.set(item.nx, item.ny, item.nz);
          _vecA.copy(_vecC).multiplyScalar(item.surfaceR * planetScale);
          _quatA.setFromUnitVectors(_upAxis, _vecC);
          _vecB.set(stagger * 0.9, h, stagger * 0.9);
          _mat4.compose(_vecA, _quatA, _vecB);
          cityMesh.setMatrixAt(i, _mat4);
        }
        cityMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // -----------------------------------------------------------------------
    // Update Golden Dao Energy Rings (Act 3)
    // -----------------------------------------------------------------------
    if (daoGroupRef.current) {
      daoGroupRef.current.visible = daoWeight > 0.005;
      if (daoWeight > 0.005) {
        const wobble = fissureWeight * 0.24 * Math.sin(elapsedTotal * 12.0);
        const ringScale = 0.72 + 0.28 * daoWeight + fissureWeight * 0.14;
        daoGroupRef.current.scale.setScalar(ringScale);
        daoGroupRef.current.rotation.x = 0.42 + wobble;
        daoGroupRef.current.rotation.z = -0.22 - wobble * 0.7;

        daoMetalMaterial.opacity = daoWeight * 0.95;
        daoMetalMaterial.emissiveIntensity = 0.85 + daoWeight * 0.65;
        daoBandMaterial.uniforms.uTime.value = elapsedTotal;
        daoBandMaterial.uniforms.uOpacity.value = daoWeight;

        if (daoInnerRingRef.current) {
          daoInnerRingRef.current.rotation.z = elapsedTotal * 0.48;
        }
        if (daoBandRingRef.current) {
          daoBandRingRef.current.rotation.z = -elapsedTotal * 0.32;
        }
        if (daoOuterRingRef.current) {
          daoOuterRingRef.current.rotation.z = elapsedTotal * 0.24;
          daoOuterRingRef.current.rotation.x = 0.52 + Math.sin(elapsedTotal * 0.6) * 0.12;
        }
      }
    }

    // -----------------------------------------------------------------------
    // Update Instanced Orbital Satellites (Act 3)
    // -----------------------------------------------------------------------
    const satMesh = satellitesInstancedRef.current;
    if (satMesh) {
      satMesh.visible = satWeight > 0.01;
      if (satWeight > 0.01) {
        for (let i = 0; i < satelliteCount; i += 1) {
          const r = satelliteSpecs.orbitRadius[i];
          const ang = satelliteSpecs.phase[i] + elapsedTotal * satelliteSpecs.speed[i];
          _vecA.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
          _eulerA.set(satelliteSpecs.tiltX[i], 0, satelliteSpecs.tiltZ[i]);
          _quatB.setFromEuler(_eulerA);
          _vecA.applyQuaternion(_quatB);

          _eulerA.set(elapsedTotal * 1.4, -ang, elapsedTotal * 0.9);
          _quatA.setFromEuler(_eulerA);
          _vecB.setScalar(satelliteSpecs.scale[i] * satWeight);
          _mat4.compose(_vecA, _quatA, _vecB);
          satMesh.setMatrixAt(i, _mat4);
        }
        satMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // -----------------------------------------------------------------------
    // Update Instanced Collapse Shards (Act 4 Fracture -> Drift -> Implosion)
    // -----------------------------------------------------------------------
    const shardMesh = shardsInstancedRef.current;
    if (shardMesh) {
      const showShards = t > 18.8 && t < 23.85;
      shardMesh.visible = showShards;
      if (showShards) {
        const erupt = smoothstep(19.0, 21.5, t);
        const pullBack = implosionCollapse * implosionCollapse;
        shardMaterial.emissive.copy(_crimsonShardCol).lerp(_goldShardCol, implosionCollapse);
        shardMaterial.emissiveIntensity = 1.4 + erupt * 0.8 + implosionCollapse * 1.4;

        for (let i = 0; i < shardCount; i += 1) {
          const dly = shardSpecs.delay[i];
          const localAppear = smoothstep(18.9 + dly * 0.7, 19.6 + dly * 0.7, t);
          const localDisappear = 1.0 - smoothstep(22.4, 23.65, t);
          const shardScale = shardSpecs.scale[i] * localAppear * localDisappear;

          const radialOut = PLANET_RADIUS + erupt * shardSpecs.drift[i];
          const radialPos = THREE.MathUtils.lerp(radialOut, 0.14, pullBack);
          const swirlAngle = pullBack * 2.8;
          const cosS = Math.cos(swirlAngle);
          const sinS = Math.sin(swirlAngle);

          const baseX = shardSpecs.nx[i] * radialPos;
          const baseY = shardSpecs.ny[i] * radialPos;
          const baseZ = shardSpecs.nz[i] * radialPos;
          _vecA.set(baseX * cosS - baseZ * sinS, baseY, baseX * sinS + baseZ * cosS);

          _eulerA.set(
            shardSpecs.spinX[i] * (erupt * 2.2 + pullBack * 3.0),
            shardSpecs.spinY[i] * (erupt * 2.2 + pullBack * 3.0),
            i * 0.37,
          );
          _quatA.setFromEuler(_eulerA);
          _vecB.set(shardScale * 1.32, shardScale * 0.34, shardScale * 1.12);
          _mat4.compose(_vecA, _quatA, _vecB);
          shardMesh.setMatrixAt(i, _mat4);
        }
        shardMesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <>
      <StudioEnvironmentRig />
      <color attach="background" args={['#040712']} />
      <fogExp2 attach="fog" args={['#040712', 0.028]} />

      {/* Warm/Cool balanced lighting rig */}
      <hemisphereLight args={['#93c5fd', '#120d26', 0.9]} />
      <directionalLight position={[5.2, 3.8, 4.6]} intensity={2.1} color="#fff3d6" />
      <directionalLight position={[-4.5, -2.0, -3.5]} intensity={0.75} color="#60a5fa" />
      <pointLight
        ref={corePointLightRef}
        position={[0, 0, 0]}
        intensity={3.0}
        distance={14}
        color="#ffedd5"
      />

      {/* Deep Space Starfield with Parallax */}
      <points ref={starPointsRef} geometry={starGeometry} material={starMaterial} />

      {/* Cosmic Seed Core (visible at genesis start & rebirth climax) */}
      <mesh ref={coreSeedRef} geometry={coreSeedGeometry} material={coreSeedMaterial} />
      <mesh ref={seedGlowRef} geometry={seedGlowGeometry} material={seedGlowMaterial} />

      {/* Swirling Cosmic Dust Nebula (InstancedMesh, 1 draw call) */}
      <instancedMesh
        ref={dustInstancedRef}
        args={[dustGeometry, dustMaterial, dustCount]}
        frustumCulled={false}
      />

      {/* Main Evolving World Group */}
      <group ref={planetGroupRef}>
        <mesh ref={planetMeshRef} geometry={planetGeometry} material={planetMaterial} />
        <mesh ref={cloudMeshRef} geometry={cloudGeometry} material={cloudMaterial} />
        <mesh ref={haloMeshRef} geometry={haloGeometry} material={haloMaterial} />

        {/* Act 3: Warm Glowing City-Light Beacons anchored to Continents */}
        <instancedMesh
          ref={cityInstancedRef}
          args={[cityGeometry, cityMaterial, citySpecs.length]}
          frustumCulled={false}
        />
      </group>

      {/* Act 3: Composite Golden Dao Energy Rings */}
      <group ref={daoGroupRef} visible={false}>
        <mesh ref={daoInnerRingRef} geometry={daoInnerGeo} material={daoMetalMaterial} />
        <mesh ref={daoBandRingRef} geometry={daoBandGeo} material={daoBandMaterial} />
        <group ref={daoOuterRingRef}>
          <mesh geometry={daoOuterGeo} material={daoMetalMaterial} />
          {daoNodeOffsets.map((pos, idx) => (
            <mesh key={idx} position={pos} geometry={daoNodeGeo} material={daoMetalMaterial} />
          ))}
        </group>
      </group>

      {/* Act 3: Tiny Orbital Satellites */}
      <instancedMesh
        ref={satellitesInstancedRef}
        args={[satelliteGeometry, satelliteMaterial, satelliteCount]}
        frustumCulled={false}
      />

      {/* Act 4: Fractured Planetary Shell Shards */}
      <instancedMesh
        ref={shardsInstancedRef}
        args={[shardGeometry, shardMaterial, shardCount]}
        frustumCulled={false}
      />
    </>
  );
};

export const CosmicIntroShowcase3D: React.FC<CosmicIntroShowcase3DProps> = ({
  isReadyToEnter = true,
  enterLabel = 'ورود به جهان',
  onEnter,
}) => {
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);
  const segmentFillRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]);
  const elapsedSecRef = useRef<number>(0);
  const startTimeMsRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : 0);
  const hasCompletedRef = useRef<boolean>(false);

  const webglSupport = useMemo(() => detectWebGLSupport(), []);
  const isFallbackModeRef = useRef<boolean>(!webglSupport.canRender);
  isFallbackModeRef.current = !webglSupport.canRender || contextLost;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const triggerEnterOnce = useCallback(() => {
    if (hasCompletedRef.current || !onEnter) return;
    hasCompletedRef.current = true;
    onEnter();
  }, [onEnter]);

  // Strict 10.0-second wall-clock timeline (50ms smooth updates, stops cleanly at INTRO_DURATION_SEC)
  useEffect(() => {
    startTimeMsRef.current = performance.now();
    elapsedSecRef.current = 0;
    setElapsedSec(0);
    hasCompletedRef.current = false;

    const timer = window.setInterval(() => {
      const nextElapsed = Math.min(
        INTRO_DURATION_SEC,
        Math.max(0, (performance.now() - startTimeMsRef.current) / 1000),
      );
      elapsedSecRef.current = nextElapsed;
      setElapsedSec(nextElapsed);

      // Update segment bars in fallback / non-WebGL mode as well
      if (isFallbackModeRef.current) {
        const segs = segmentFillRefs.current;
        for (let s = 0; s < COSMIC_INTRO_ACTS.length; s += 1) {
          const el = segs[s];
          if (!el) continue;
          const act = COSMIC_INTRO_ACTS[s];
          const segDuration = Math.max(0.001, act.endSec - act.startSec);
          const ratio = clamp01((nextElapsed - act.startSec) / segDuration);
          el.style.transform = `scaleX(${ratio.toFixed(4)})`;
        }
      }

      if (nextElapsed >= INTRO_DURATION_SEC) {
        window.clearInterval(timer);
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, []);

  const frame: IntroSceneFrame = useMemo(() => getIntroSceneAtTime(elapsedSec), [elapsedSec]);

  // Automatically finish and enter the game immediately at 10.0s once data is ready
  useEffect(() => {
    if (frame.finished && isReadyToEnter) {
      triggerEnterOnce();
    }
  }, [frame.finished, isReadyToEnter, triggerEnterOnce]);

  const activeActIndex = useMemo(() => {
    const idx = COSMIC_INTRO_ACTS.findIndex((act) => act.id === frame.id);
    return idx >= 0 ? idx : 0;
  }, [frame.id]);

  const activeAct = COSMIC_INTRO_ACTS[activeActIndex] ?? COSMIC_INTRO_ACTS[0];
  const canSkipNow = frame.canSkip && isReadyToEnter;

  const handleSelectAct = useCallback((actIndex: number) => {
    const targetAct = COSMIC_INTRO_ACTS[actIndex];
    if (!targetAct) return;
    startTimeMsRef.current = performance.now() - targetAct.startSec * 1000;
    elapsedSecRef.current = targetAct.startSec;
    setElapsedSec(targetAct.startSec);
  }, []);

  const handleSkipOrEnter = useCallback(() => {
    if (!canSkipNow) return;
    triggerEnterOnce();
  }, [canSkipNow, triggerEnterOnce]);

  const fallbackBackdrop = (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{
        background: `radial-gradient(circle at 50% 48%, ${activeAct.accentColor}30 0%, #070b18 52%, #040712 100%)`,
      }}
      aria-hidden="true"
    >
      <div
        className="w-40 h-40 sm:w-52 sm:h-52 rounded-full border border-white/15 transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 35% 35%, ${activeAct.accentColor}, #0b1120 75%)`,
          boxShadow: `0 0 80px ${activeAct.accentColor}55`,
        }}
      />
    </div>
  );

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="نمایش سینمایی ۱۰ ثانیه‌ای آغاز تکوین"
      className="fixed inset-0 z-[80] w-full h-[100dvh] overflow-hidden bg-[#040712] text-slate-100 select-none"
    >
      {/* Full-viewport 3D Canvas Layer (100% Unobstructed Center) */}
      <div className="absolute inset-0 webgl-canvas-container">
        {!webglSupport.canRender || contextLost || shouldBypassSecondaryWebGLCanvas() ? (
          fallbackBackdrop
        ) : (
          <CosmicWebGLErrorBoundary fallback={fallbackBackdrop}>
            <Canvas
              dpr={webglSupport.isSoftwareGl ? 1 : [1, 1.5]}
              camera={{ position: [0, 1.08, 5.47], fov: 42, near: 0.1, far: 90 }}
              gl={{
                antialias: !webglSupport.isSoftwareGl,
                powerPreference: 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.12,
              }}
              onCreated={({ gl }) => {
                gl.outputColorSpace = THREE.SRGBColorSpace;
                const canvas = gl.domElement;
                canvas.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault();
                  setContextLost(true);
                });
                canvas.addEventListener('webglcontextrestored', () => {
                  setContextLost(false);
                });
              }}
            >
              <WebGLSceneLifecycleGuard sceneId="cosmic_intro" />
              <CosmicLifecycleScene
                prefersReducedMotion={prefersReducedMotion}
                elapsedSecRef={elapsedSecRef}
                segmentFillRefs={segmentFillRefs}
              />
            </Canvas>
          </CosmicWebGLErrorBoundary>
        )}
      </div>

      {/* Measured Edge Scrims for Legibility without Obstructing Center */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background: 'linear-gradient(180deg, rgba(4, 7, 18, 0.82) 0%, rgba(4, 7, 18, 0) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56"
        style={{
          background: 'linear-gradient(0deg, rgba(4, 7, 18, 0.94) 0%, rgba(4, 7, 18, 0) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Minimal Overlay UI */}
      <div className="pointer-events-none relative z-10 w-full h-full flex flex-col justify-between px-4 sm:px-8 py-4 sm:py-7">
        {/* Top Row: Clean Game Title, 10s Counter & Skip Button (unlocked at 1.0s) */}
        <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-base sm:text-2xl font-black tracking-tight text-amber-50 whitespace-nowrap truncate">
              تکوین: معمار سیارات
            </h1>
            <span
              className="text-xs sm:text-sm font-bold tabular-nums px-2.5 py-1 rounded-lg border border-amber-400/30 bg-slate-950/70 text-amber-200 whitespace-nowrap shrink-0"
              aria-live="off"
            >
              {elapsedSec.toFixed(1)} / {INTRO_DURATION_SEC} ثانیه
            </span>
          </div>

          {onEnter && (
            <button
              type="button"
              disabled={!canSkipNow}
              onClick={handleSkipOrEnter}
              className={`pointer-events-auto min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                canSkipNow
                  ? 'bg-slate-900/80 hover:bg-slate-800 text-amber-200 border-amber-400/45 cursor-pointer'
                  : 'bg-slate-950/50 text-slate-500 border-slate-800 cursor-not-allowed'
              }`}
            >
              رد کردن (Skip)
            </button>
          )}
        </header>

        {/* Bottom Compact Dock: 4-Scene Title & Subtitle + 10s Progress Bar + Enter CTA */}
        <footer className="w-full max-w-lg mx-auto flex flex-col items-center gap-3.5 pb-1 sm:pb-2">
          <div className="w-full space-y-2.5 text-center">
            <div className="min-h-[56px] flex flex-col items-center justify-center overflow-hidden px-2">
              <AnimatePresence mode="wait">
                <motion.div
                  key={frame.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-1"
                >
                  <p
                    className="text-base sm:text-xl font-black tracking-wide"
                    style={{ color: activeAct.accentColor }}
                  >
                    {frame.titleFa}
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-slate-300 leading-relaxed">
                    {frame.subtitleFa}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Unified 10-Second Progress Bar + Remaining Seconds */}
            <div className="w-full space-y-1.5">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold text-slate-300 tabular-nums">
                <span>
                  {Math.min(INTRO_DURATION_SEC, Math.ceil(elapsedSec))} / {INTRO_DURATION_SEC} ثانیه
                </span>
                <span className="text-amber-300">{frame.progressPercent}%</span>
              </div>
              <div
                className="w-full h-1.5 rounded-full overflow-hidden bg-slate-800/80"
                role="progressbar"
                aria-valuenow={frame.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="پیشرفت انیمیشن ۱۰ ثانیه‌ای ورود به بازی"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-75 ease-linear"
                  style={{
                    width: `${frame.progressPercent}%`,
                    background: `linear-gradient(90deg, ${activeAct.accentColor}, #fde047)`,
                  }}
                />
              </div>
            </div>

            {/* 4-Scene Proportional Timeline Indicator (3s / 4s / 2s / 1s) */}
            <div
              className="grid gap-2 w-full"
              style={{ gridTemplateColumns: '3fr 4fr 2fr 1fr' }}
              role="tablist"
              aria-label="مراحل ۴گانه اینتروی ۱۰ ثانیه‌ای"
            >
              {COSMIC_INTRO_ACTS.map((act, idx) => {
                const isActive = idx === activeActIndex;
                return (
                  <button
                    key={act.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={act.label}
                    onClick={() => handleSelectAct(idx)}
                    className="pointer-events-auto py-1.5 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded"
                  >
                    <div
                      className="h-1.5 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: 'rgba(148, 163, 184, 0.24)' }}
                    >
                      <div
                        ref={(el) => {
                          segmentFillRefs.current[idx] = el;
                        }}
                        className="h-full w-full origin-right rounded-full will-change-transform"
                        style={{
                          transform: idx < activeActIndex ? 'scaleX(1)' : 'scaleX(0)',
                          backgroundColor: act.accentColor,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {onEnter && (
            <button
              type="button"
              disabled={!canSkipNow}
              onClick={handleSkipOrEnter}
              className="pointer-events-auto min-h-[44px] min-w-[172px] px-7 py-2 text-sm sm:text-base font-extrabold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-wait active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              style={{
                backgroundColor: canSkipNow ? '#fbbf24' : 'rgba(30, 41, 59, 0.92)',
                color: canSkipNow ? '#090d1a' : '#cbd5e1',
                border: canSkipNow
                  ? '1px solid rgba(254, 240, 138, 0.85)'
                  : '1px solid rgba(148, 163, 184, 0.35)',
                boxShadow: canSkipNow ? '0 8px 28px rgba(251, 191, 36, 0.32)' : 'none',
              }}
            >
              {!isReadyToEnter ? 'در حال آماده‌سازی...' : enterLabel}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
