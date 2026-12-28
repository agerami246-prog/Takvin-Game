import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Points } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SkipForward, Sparkles } from 'lucide-react';
import type { SeedSkin } from '../types/game';
import { toArchetypeSeedId } from '../config/seedSkins';

export interface PlanetGenesisSequenceProps {
  seedSkin: SeedSkin;
  planetName?: string;
  raceName?: string;
  onComplete: () => void;
}

// 12-second cinematic timeline
const TOTAL_DURATION = 12.0;
const STAGE_2_START = 3.0;
const STAGE_3_START = 6.0;
const STAGE_4_START = 9.0;
const METEOR_IMPACT_TIME = 10.15;
const DIVE_START = 10.45;
const FADE_OUT_START = 11.35;

const PLANET_BASE_RADIUS = 1.38;
const OCEAN_TARGET_SCALE = 1.396;

// Pre-allocated scratch math objects (Zero GC in useFrame)
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();
const _meteorPos = new THREE.Vector3();
const _meteorPrevPos = new THREE.Vector3();
const _meteorDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _quatScratch = new THREE.Quaternion();
const _matScratch = new THREE.Matrix4();
const _scaleScratch = new THREE.Vector3();
const _posScratch = new THREE.Vector3();
const _tangentA = new THREE.Vector3();
const _tangentB = new THREE.Vector3();
const _impactNormal = new THREE.Vector3(0.32, 0.44, 0.84).normalize();

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function sampleOrbitCam(timeSec: number, out: THREE.Vector3): void {
  // Smooth cinematic camera arc:
  // 0..3s: Distant cosmic wide shot -> sweeping orbital approach around molten core
  // 3..6s: Tighter orbital rotation as crust cools & mountains rise
  // 6..9s: Closing in to capture oceans filling, steam plumes & atmospheric ring
  // 9..10.45s: Framed slightly back for the Law Seed Meteor arc & impact shockwave
  const cosmicApproach = easeInOutCubic(smoothstep(0.0, 3.4, timeSec));
  const crustOrbit = easeInOutCubic(smoothstep(3.0, 6.2, timeSec));
  const oceanCloseIn = easeInOutCubic(smoothstep(5.8, 9.0, timeSec));
  const impactPull = smoothstep(8.8, 10.15, timeSec);

  const dist =
    THREE.MathUtils.lerp(10.6, 6.4, cosmicApproach) -
    crustOrbit * 1.15 -
    oceanCloseIn * 1.1 +
    impactPull * 0.45;

  const orbitAngle =
    -0.85 +
    cosmicApproach * 1.25 +
    crustOrbit * 1.1 +
    oceanCloseIn * 0.72 +
    impactPull * 0.18;

  const elevY =
    THREE.MathUtils.lerp(2.75, 1.38, cosmicApproach) +
    crustOrbit * 0.58 +
    oceanCloseIn * 0.32;

  out.set(Math.sin(orbitAngle) * dist, elevY, Math.cos(orbitAngle) * dist);
}

/**
 * Deterministic 3D trigonometric FBM continent height function.
 * Shared mathematically with the GLSL planet vertex/fragment shaders so that
 * 3D InstancedMesh forest canopies & steam vents sit accurately on terrain.
 */
function sampleContinentElevation(nx: number, ny: number, nz: number): number {
  const f1 =
    Math.sin(nx * 2.4 + 0.6) * Math.cos(ny * 2.2 - 0.3) * Math.sin(nz * 2.5 + 1.1);
  const f2 =
    Math.sin(nx * 4.8 - nz * 3.1 + 1.4) * Math.cos(ny * 4.5 + nx * 2.1) * 0.52;
  const f3 =
    (1 - Math.abs(Math.sin(nx * 7.8 + ny * 6.4 - nz * 5.2))) * 0.34 - 0.14;
  const f4 = Math.sin(nx * 13.5 + nz * 11.2) * Math.cos(ny * 12.1) * 0.12;
  const impactSpot = Math.max(
    0,
    nx * _impactNormal.x + ny * _impactNormal.y + nz * _impactNormal.z,
  );
  const impactHighland = Math.pow(impactSpot, 3.0) * 0.38;
  return f1 * 0.58 + f2 * 0.32 + f3 * 0.28 + f4 * 0.15 + impactHighland;
}

type GenesisBiomeKind = 'arctic' | 'volcanic' | 'desert' | 'oceanic' | 'balanced';

function resolveGenesisBiomeKind(seedSkin: SeedSkin): GenesisBiomeKind {
  const archetype = toArchetypeSeedId(seedSkin.id);
  const text =
    `${seedSkin.id} ${seedSkin.title} ${seedSkin.category ?? ''} ${seedSkin.description}`.toLowerCase();

  if (
    archetype === 'norse' ||
    text.includes('یخ') ||
    text.includes('برف') ||
    text.includes('قطب')
  ) {
    return 'arctic';
  }
  if (
    archetype === 'mythic' ||
    archetype === 'apocalyptic' ||
    text.includes('آتش') ||
    text.includes('آتشفشان') ||
    text.includes('گدازه') ||
    text.includes('اژدها')
  ) {
    return 'volcanic';
  }
  if (
    archetype === 'egyptian' ||
    archetype === 'steampunk' ||
    text.includes('صحرا') ||
    text.includes('شن') ||
    text.includes('مصر')
  ) {
    return 'desert';
  }
  if (
    archetype === 'atlantis' ||
    archetype === 'cthulhu' ||
    text.includes('اقیانوس') ||
    text.includes('دریا') ||
    text.includes('آتلانتیس')
  ) {
    return 'oceanic';
  }
  return 'balanced';
}

let cachedGenesisSoftwareGl: boolean | null = null;

function detectGenesisWebGL(): { canRender: boolean; isSoftwareGl: boolean } {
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
    if (cachedGenesisSoftwareGl === null) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const rendererName = String(gl.getParameter(param) ?? '');
      cachedGenesisSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
        rendererName,
      );
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { canRender: true, isSoftwareGl: cachedGenesisSoftwareGl };
  } catch {
    return { canRender: false, isSoftwareGl: true };
  }
}

class GenesisWebGLErrorBoundary extends React.Component<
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

const GenesisStudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.62;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};

// Shared GLSL Noise Chunk for Planet & Core Shaders
const GLSL_PLANET_NOISE = `
  float continentElevation(vec3 n) {
    float f1 = sin(n.x * 2.4 + 0.6) * cos(n.y * 2.2 - 0.3) * sin(n.z * 2.5 + 1.1);
    float f2 = sin(n.x * 4.8 - n.z * 3.1 + 1.4) * cos(n.y * 4.5 + n.x * 2.1) * 0.52;
    float f3 = (1.0 - abs(sin(n.x * 7.8 + n.y * 6.4 - n.z * 5.2))) * 0.34 - 0.14;
    float f4 = sin(n.x * 13.5 + n.z * 11.2) * cos(n.y * 12.1) * 0.12;
    float impactSpot = max(0.0, dot(normalize(n), normalize(vec3(0.32, 0.44, 0.84))));
    float impactHighland = pow(impactSpot, 3.0) * 0.38;
    return f1 * 0.58 + f2 * 0.32 + f3 * 0.28 + f4 * 0.15 + impactHighland;
  }

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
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

  float fbm3D(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3D(p);
      p = p * 2.07 + vec3(1.7, 9.2, 4.3);
      a *= 0.5;
    }
    return v;
  }
`;

interface GenesisSceneProps {
  seedSkin: SeedSkin;
  elapsedRef: React.MutableRefObject<number>;
  prefersReducedMotion: boolean;
  isSkipping: boolean;
}

const GenesisScene: React.FC<GenesisSceneProps> = ({
  seedSkin,
  elapsedRef,
  prefersReducedMotion,
  isSkipping,
}) => {
  const { camera } = useThree();
  const biomeKind = useMemo(() => resolveGenesisBiomeKind(seedSkin), [seedSkin]);
  const primaryColor = useMemo(() => new THREE.Color(seedSkin.primaryColor), [seedSkin.primaryColor]);
  const accentColor = useMemo(() => new THREE.Color(seedSkin.accentColor), [seedSkin.accentColor]);

  // Refs for animated 3D groups & meshes
  const dustPointsRef = useRef<THREE.Points>(null);
  const moltenCoreRef = useRef<THREE.Mesh>(null);
  const coronaHaloRef = useRef<THREE.Mesh>(null);
  const planetGroupRef = useRef<THREE.Group>(null);
  const planetMeshRef = useRef<THREE.Mesh>(null);
  const oceanMeshRef = useRef<THREE.Mesh>(null);
  const steamPointsRef = useRef<THREE.Points>(null);
  const cloudShellRef = useRef<THREE.Mesh>(null);
  const atmosphereRef = useRef<THREE.Mesh>(null);
  const cloudRingGroupRef = useRef<THREE.Group>(null);
  const cloudRingPointsRef = useRef<THREE.Points>(null);
  const meteorGroupRef = useRef<THREE.Group>(null);
  const meteorStreakRef = useRef<THREE.Mesh>(null);
  const meteorTailRef = useRef<THREE.Points>(null);
  const impactRingRef = useRef<THREE.Mesh>(null);
  const impactLightRef = useRef<THREE.PointLight>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);
  const forestInstancedRef = useRef<THREE.InstancedMesh>(null);
  const capitalGroupRef = useRef<THREE.Group>(null);
  const starFieldRef = useRef<THREE.Points>(null);

  // --- 1. Background Deep Space Starfield ---
  const starCount = 960;
  const { starPositions, starColors } = useMemo(() => {
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const c1 = new THREE.Color('#e0f2fe');
    const c2 = new THREE.Color('#fef3c7');
    const c3 = new THREE.Color(seedSkin.primaryColor).lerp(new THREE.Color('#ffffff'), 0.45);
    const tmp = new THREE.Color();

    for (let i = 0; i < starCount; i += 1) {
      const r = 19 + Math.random() * 32;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);

      const pick = i % 5;
      tmp.copy(pick === 0 ? c3 : pick % 2 === 0 ? c2 : c1);
      const bright = 0.55 + Math.random() * 0.45;
      col[i * 3] = tmp.r * bright;
      col[i * 3 + 1] = tmp.g * bright;
      col[i * 3 + 2] = tmp.b * bright;
    }
    return { starPositions: pos, starColors: col };
  }, [seedSkin.primaryColor]);

  // --- 2. Stage 1: Cosmic Dust Spiral Particles (<Points>) ---
  const dustCount = 1500;
  const dustData = useMemo(() => {
    const positions = new Float32Array(dustCount * 3);
    const colors = new Float32Array(dustCount * 3);
    const initialParams = new Float32Array(dustCount * 4); // radius, angle, yOffset, speed
    const goldCol = new THREE.Color('#fde047');
    const fireCol = new THREE.Color('#fb923c');
    const seedCol = new THREE.Color(seedSkin.primaryColor).lerp(new THREE.Color('#ffffff'), 0.25);
    const tmp = new THREE.Color();

    for (let i = 0; i < dustCount; i += 1) {
      const arm = i % 3;
      const t = Math.pow(Math.random(), 0.72);
      const radius = 1.15 + t * 5.6;
      const angle = (arm * Math.PI * 2) / 3 + t * 4.6 + (Math.random() - 0.5) * 0.85;
      const yOffset = (Math.random() - 0.5) * (0.45 + t * 1.55);
      const speed = 1.1 + (1 - t) * 1.65;

      initialParams[i * 4] = radius;
      initialParams[i * 4 + 1] = angle;
      initialParams[i * 4 + 2] = yOffset;
      initialParams[i * 4 + 3] = speed;

      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = yOffset;
      positions[i * 3 + 2] = Math.sin(angle) * radius;

      const mixFactor = Math.random();
      if (mixFactor < 0.44) {
        tmp.copy(goldCol);
      } else if (mixFactor < 0.78) {
        tmp.copy(fireCol);
      } else {
        tmp.copy(seedCol);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    return { positions, colors, initialParams };
  }, [seedSkin.primaryColor]);

  const dustMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 1.0 },
          uPointScale: { value: 1.0 },
        },
        vertexShader: `
          varying vec3 vColor;
          uniform float uPointScale;
          void main() {
            vColor = color;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp((42.0 * uPointScale) / max(1.0, -mvPosition.z), 2.5, 24.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          uniform float uOpacity;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float glow = pow(1.0 - d * 2.0, 1.6);
            gl_FragColor = vec4(vColor * (0.95 + glow * 0.75), glow * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      }),
    [],
  );

  // --- 3. Stage 1: Molten Core ShaderMaterial (Enhanced Emissive Lava) & Corona Halo ---
  const moltenCoreMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uHeat: { value: 1.0 },
          uPrimaryColor: { value: primaryColor.clone() },
        },
        vertexShader: `
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vLocalPos;
          varying vec3 vViewPos;
          ${GLSL_PLANET_NOISE}
          void main() {
            vNormal = normalize(normalMatrix * normal);
            float pulse = fbm3D(position * 2.7 + vec3(uTime * 0.6));
            vec3 displaced = position * (1.0 + (pulse - 0.45) * 0.16);
            vLocalPos = displaced;
            vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
            vViewPos = -mvPos.xyz;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uHeat;
          uniform vec3 uPrimaryColor;
          varying vec3 vNormal;
          varying vec3 vLocalPos;
          varying vec3 vViewPos;
          ${GLSL_PLANET_NOISE}
          void main() {
            vec3 p = normalize(vLocalPos);
            float n1 = fbm3D(p * 3.8 + vec3(uTime * 0.32, -uTime * 0.24, uTime * 0.18));
            float n2 = fbm3D(p * 8.2 - vec3(uTime * 0.42));
            float veins = smoothstep(0.34, 0.74, n1 * 0.68 + n2 * 0.38);
            float hotSeam = smoothstep(0.62, 0.92, veins);

            vec3 darkCrust = vec3(0.14, 0.03, 0.015);
            vec3 magmaOrange = vec3(1.05, 0.36, 0.04);
            vec3 moltenGold = vec3(1.35, 0.85, 0.24);
            vec3 whiteHot = vec3(1.45, 1.32, 0.92);

            vec3 col = mix(darkCrust, magmaOrange, veins);
            col = mix(col, moltenGold, hotSeam);
            col = mix(col, whiteHot, smoothstep(0.76, 0.97, veins));
            col = mix(col, uPrimaryColor * 1.45, 0.14 * veins);

            vec3 viewDir = normalize(vViewPos);
            float rim = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormal))), 2.2);
            col += vec3(1.2, 0.68, 0.18) * rim * 1.15;

            gl_FragColor = vec4(col * uHeat, 1.0);
          }
        `,
      }),
    [primaryColor],
  );

  const coronaMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0.75 },
          uColor: { value: new THREE.Color('#fb923c') },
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
          varying vec3 vNormal;
          varying vec3 vViewDir;
          uniform float uOpacity;
          uniform vec3 uColor;
          void main() {
            float fresnel = pow(max(0.0, 0.68 - dot(vViewDir, -vNormal)), 2.4);
            gl_FragColor = vec4(uColor * 1.3, fresnel * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  // --- 4. Stage 2 & 4: Tectonic Planet Terrain Shader (Emissive Lava Fissures -> Mountains -> Capital Beacon) ---
  const planetMaterial = useMemo(() => {
    const biomeTint =
      biomeKind === 'arctic'
        ? new THREE.Color('#cbd5e1')
        : biomeKind === 'desert'
          ? new THREE.Color('#d97706')
          : biomeKind === 'volcanic'
            ? new THREE.Color('#7c2d12')
            : new THREE.Color('#16a34a');

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCrustScale: { value: 0.0 },
        uMountainRise: { value: 0.0 },
        uCooling: { value: 0.0 },
        uGreening: { value: 0.0 },
        uWaveRadius: { value: 0.0 },
        uCapitalGlow: { value: 0.0 },
        uImpactDir: { value: _impactNormal.clone() },
        uPrimaryColor: { value: primaryColor.clone() },
        uAccentColor: { value: accentColor.clone() },
        uBiomeForestTint: { value: biomeTint },
        uIsArctic: { value: biomeKind === 'arctic' ? 1.0 : 0.0 },
        uIsVolcanic: { value: biomeKind === 'volcanic' ? 1.0 : 0.0 },
        uSunDir: { value: new THREE.Vector3(0.62, 0.68, 0.42).normalize() },
      },
      vertexShader: `
        uniform float uMountainRise;
        uniform float uCrustScale;
        varying vec3 vSphereDir;
        varying float vElevation;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        ${GLSL_PLANET_NOISE}

        vec3 displacedPos(vec3 n) {
          float elev = continentElevation(n);
          float landPush = max(-0.08, elev) * 0.21 * uMountainRise;
          float ridgePush = smoothstep(0.14, 0.56, elev) * 0.14 * uMountainRise;
          float radius = ${PLANET_BASE_RADIUS.toFixed(3)} + landPush + ridgePush;
          return n * radius * uCrustScale;
        }

        void main() {
          vec3 n = normalize(position);
          vSphereDir = n;
          vElevation = continentElevation(n);

          vec3 p0 = displacedPos(n);

          // Tangent finite differences for crisp mountain shading
          vec3 upRef = abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 t1 = normalize(cross(upRef, n));
          vec3 t2 = normalize(cross(n, t1));
          float eps = 0.022;
          vec3 p1 = displacedPos(normalize(n + t1 * eps));
          vec3 p2 = displacedPos(normalize(n + t2 * eps));
          vec3 calcNormal = normalize(cross(p1 - p0, p2 - p0));
          if (dot(calcNormal, n) < 0.0) calcNormal = -calcNormal;

          vWorldNormal = normalize((modelMatrix * vec4(calcNormal, 0.0)).xyz);
          vec4 worldPos = modelMatrix * vec4(p0, 1.0);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uCooling;
        uniform float uGreening;
        uniform float uWaveRadius;
        uniform float uCapitalGlow;
        uniform vec3 uImpactDir;
        uniform vec3 uPrimaryColor;
        uniform vec3 uAccentColor;
        uniform vec3 uBiomeForestTint;
        uniform float uIsArctic;
        uniform float uIsVolcanic;
        uniform vec3 uSunDir;

        varying vec3 vSphereDir;
        varying float vElevation;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;

        ${GLSL_PLANET_NOISE}

        void main() {
          vec3 dir = normalize(vSphereDir);
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(vViewDir);
          vec3 L = normalize(uSunDir);

          float detail = fbm3D(dir * 9.5);
          float crackA = 1.0 - smoothstep(0.0, 0.15, abs(fbm3D(dir * 5.8 + vec3(0.4)) - 0.5));
          float crackB = 1.0 - smoothstep(0.0, 0.11, abs(fbm3D(dir * 12.2 - vec3(uTime * 0.05)) - 0.5));
          float crack = max(crackA, crackB * 0.72);
          float pulse = 0.84 + 0.16 * sin(uTime * 4.2 + detail * 8.0);

          // Rich emissive magma colors
          vec3 magmaGlow = mix(vec3(1.15, 0.32, 0.04), vec3(1.45, 1.05, 0.42), crack * pulse);

          // Cooled planetary crust & terrain layers
          vec3 basalt = vec3(0.11, 0.13, 0.18);
          vec3 coastalSand = mix(vec3(0.7, 0.6, 0.44), vec3(0.45, 0.49, 0.54), uIsArctic * 0.65);
          vec3 highlandRock = mix(vec3(0.38, 0.34, 0.31), vec3(0.28, 0.22, 0.2), uIsVolcanic * 0.5);
          vec3 snowPeak = vec3(0.94, 0.97, 1.0);

          vec3 rockColor = basalt;
          rockColor = mix(rockColor, coastalSand, smoothstep(-0.04, 0.08, vElevation));
          rockColor = mix(rockColor, highlandRock, smoothstep(0.08, 0.28, vElevation));
          rockColor = mix(rockColor, snowPeak, smoothstep(0.36 - uIsArctic * 0.24, 0.56 - uIsArctic * 0.22, vElevation + detail * 0.08));

          // Transition from molten fissures -> cooled stone & mountains
          float crackFade = (1.0 - smoothstep(0.0, 0.94, uCooling)) * (0.48 + 0.52 * crack);
          float fissureHeat = crack * (1.0 - smoothstep(0.22, 0.96, uCooling));
          vec3 surfaceAlbedo = mix(magmaGlow * 0.76, rockColor, smoothstep(0.05, 0.86, uCooling));

          // Stage 4: Radial Law Wave & Forest Greening from Meteor Impact
          float angDist = acos(clamp(dot(dir, normalize(uImpactDir)), -1.0, 1.0));
          float waveMask = 1.0 - smoothstep(uWaveRadius - 0.35, uWaveRadius + 0.05, angDist);
          float ringEdge = smoothstep(uWaveRadius - 0.28, uWaveRadius - 0.08, angDist) *
                           (1.0 - smoothstep(uWaveRadius - 0.06, uWaveRadius + 0.05, angDist));

          float fertileMask = smoothstep(0.015, 0.09, vElevation) * (1.0 - smoothstep(0.26, 0.42, vElevation));
          vec3 lushForest = mix(vec3(0.08, 0.5, 0.22), vec3(0.2, 0.75, 0.36), detail);
          lushForest = mix(lushForest, uBiomeForestTint, 0.28);
          lushForest = mix(lushForest, uPrimaryColor * 0.9, 0.14);

          float forestFactor = uGreening * waveMask * fertileMask;
          surfaceAlbedo = mix(surfaceAlbedo, lushForest, forestFactor * 0.92);

          // Analytical 3D Lighting (Sun + Cool Sky Hemisphere)
          float diff = max(dot(N, L), 0.0);
          float hemi = dot(N, vec3(0.0, 1.0, 0.0)) * 0.5 + 0.5;
          vec3 ambient = mix(vec3(0.06, 0.08, 0.16), vec3(0.24, 0.3, 0.45), hemi);
          vec3 litColor = surfaceAlbedo * (ambient + diff * vec3(1.22, 1.15, 1.02));

          // Molten emissive lava veins (Stage 2) + Law Meteor Wave Glow (Stage 4)
          litColor += magmaGlow * (crackFade * 1.25 + fissureHeat * 1.15) * pulse;
          litColor += mix(uPrimaryColor, uAccentColor, 0.45) * ringEdge * uGreening * 1.65;

          // Golden civilization capital sanctuary glow around impact valley
          float capitalSpot = exp(-angDist * angDist * 52.0) * uCapitalGlow;
          litColor += mix(vec3(1.0, 0.82, 0.32), uAccentColor, 0.35) * capitalSpot * 1.25;

          // Atmospheric Fresnel rim
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
          litColor += mix(vec3(0.28, 0.68, 1.0), uPrimaryColor, 0.28) * fresnel * 0.32 * uCooling;

          gl_FragColor = vec4(litColor, 1.0);
        }
      `,
    });
  }, [accentColor, biomeKind, primaryColor]);

  // --- 5. Stage 3: Luminous Ocean ShaderMaterial ---
  const oceanMaterial = useMemo(() => {
    const deepHex =
      biomeKind === 'volcanic'
        ? '#0f4c5c'
        : biomeKind === 'arctic'
          ? '#0284c7'
          : '#0369a1';
    const shallowHex =
      biomeKind === 'volcanic'
        ? '#2dd4bf'
        : biomeKind === 'arctic'
          ? '#7dd3fc'
          : '#22d3ee';

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uDeepColor: { value: new THREE.Color(deepHex) },
        uShallowColor: { value: new THREE.Color(shallowHex) },
        uSunDir: { value: new THREE.Vector3(0.62, 0.68, 0.42).normalize() },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vSpherePos;
        void main() {
          vSpherePos = normalize(position);
          vNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSunDir;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vSpherePos;
        ${GLSL_PLANET_NOISE}
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(vViewDir);
          vec3 L = normalize(uSunDir);

          float ripple = fbm3D(vSpherePos * 14.5 + vec3(uTime * 0.38, -uTime * 0.22, uTime * 0.31));
          vec3 perturbedN = normalize(N + vec3(ripple - 0.5) * 0.18);

          float diff = max(dot(perturbedN, L), 0.0);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(perturbedN, H), 0.0), 60.0);

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
          vec3 waterCol = mix(uDeepColor, uShallowColor, 0.36 + ripple * 0.46 + fresnel * 0.35);
          waterCol *= (0.4 + diff * 0.88);
          waterCol += vec3(0.9, 0.98, 1.0) * spec * 0.98;
          waterCol += uShallowColor * fresnel * 0.48;

          gl_FragColor = vec4(waterCol, uOpacity);
        }
      `,
      transparent: true,
      depthWrite: true,
    });
  }, [biomeKind]);

  // --- 5b. Stage 3: Water Vapor / Steam Plumes Rising When Oceans Meet Hot Crust ---
  const steamCount = 520;
  const steamData = useMemo(() => {
    const pos = new Float32Array(steamCount * 3);
    const col = new Float32Array(steamCount * 3);
    const meta = new Float32Array(steamCount * 5); // nx, ny, nz, surfaceR, phase
    const cVaporA = new THREE.Color('#e0f2fe');
    const cVaporB = new THREE.Color('#bae6fd');
    const tmp = new THREE.Color();

    let filled = 0;
    const candidates = 2400;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < candidates && filled < steamCount; i += 1) {
      const y = 1 - (i / (candidates - 1)) * 2;
      const rSlice = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const nx = Math.cos(theta) * rSlice;
      const nz = Math.sin(theta) * rSlice;
      const elev = sampleContinentElevation(nx, y, nz);

      // Concentrate steam plumes along ocean basins and hot volcanic shorelines
      if (elev >= -0.18 && elev <= 0.12) {
        const len = Math.hypot(nx, y, nz) || 1;
        const ux = nx / len;
        const uy = y / len;
        const uz = nz / len;
        const surfaceR = OCEAN_TARGET_SCALE + 0.02;

        meta[filled * 5] = ux;
        meta[filled * 5 + 1] = uy;
        meta[filled * 5 + 2] = uz;
        meta[filled * 5 + 3] = surfaceR;
        meta[filled * 5 + 4] = (filled * 0.137) % 1;

        pos[filled * 3] = ux * surfaceR;
        pos[filled * 3 + 1] = uy * surfaceR;
        pos[filled * 3 + 2] = uz * surfaceR;

        tmp.copy(filled % 2 === 0 ? cVaporA : cVaporB);
        col[filled * 3] = tmp.r;
        col[filled * 3 + 1] = tmp.g;
        col[filled * 3 + 2] = tmp.b;
        filled += 1;
      }
    }

    return { pos, col, meta, count: filled };
  }, []);

  const steamMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
        },
        vertexShader: `
          varying vec3 vColor;
          void main() {
            vColor = color;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(54.0 / max(1.0, -mvPos.z), 4.0, 26.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          uniform float uOpacity;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float puff = pow(1.0 - d * 2.0, 2.0);
            gl_FragColor = vec4(vColor, puff * uOpacity * 0.48);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      }),
    [],
  );

  // --- 6. Stage 3: Atmospheric Cloud Shell & Equatorial Cloud Ring ---
  const cloudShellMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0.62, 0.68, 0.42).normalize() },
        },
        vertexShader: `
          varying vec3 vSpherePos;
          varying vec3 vWorldNormal;
          void main() {
            vSpherePos = normalize(position);
            vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uSunDir;
          varying vec3 vSpherePos;
          varying vec3 vWorldNormal;
          ${GLSL_PLANET_NOISE}
          void main() {
            vec3 p = vSpherePos * 3.4 + vec3(uTime * 0.12, uTime * 0.04, -uTime * 0.08);
            float c = fbm3D(p);
            float cloudAlpha = smoothstep(0.47, 0.72, c) * uOpacity;
            if (cloudAlpha < 0.01) discard;
            float lit = 0.45 + 0.65 * max(dot(normalize(vWorldNormal), normalize(uSunDir)), 0.0);
            vec3 cloudCol = mix(vec3(0.68, 0.82, 0.98), vec3(1.0, 0.99, 0.96), lit);
            gl_FragColor = vec4(cloudCol * lit, cloudAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  const atmosphereMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color('#38bdf8').lerp(primaryColor, 0.25) },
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
          varying vec3 vNormal;
          varying vec3 vViewDir;
          uniform float uOpacity;
          uniform vec3 uColor;
          void main() {
            float rim = pow(max(0.0, 0.64 - dot(vViewDir, -vNormal)), 2.6);
            gl_FragColor = vec4(uColor * 1.18, rim * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
      }),
    [primaryColor],
  );

  // Cloud Ring Particles (<Points>) & Translucent Ribbon
  const cloudRingCount = 780;
  const cloudRingData = useMemo(() => {
    const pos = new Float32Array(cloudRingCount * 3);
    const col = new Float32Array(cloudRingCount * 3);
    const base = new Float32Array(cloudRingCount * 3); // radius, angle, yOffset
    const cWhite = new THREE.Color('#f0f9ff');
    const cSky = new THREE.Color('#7dd3fc').lerp(primaryColor, 0.22);
    const tmp = new THREE.Color();

    for (let i = 0; i < cloudRingCount; i += 1) {
      const r = 1.76 + Math.random() * 0.56;
      const ang = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 0.14;
      base[i * 3] = r;
      base[i * 3 + 1] = ang;
      base[i * 3 + 2] = y;

      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(ang) * r;

      tmp.copy(i % 3 === 0 ? cSky : cWhite);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
    }
    return { pos, col, base };
  }, [primaryColor]);

  const cloudRingPointsMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
        },
        vertexShader: `
          varying vec3 vColor;
          void main() {
            vColor = color;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(24.0 / max(1.0, -mvPos.z), 2.0, 14.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          uniform float uOpacity;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float soft = pow(1.0 - d * 2.0, 1.8);
            gl_FragColor = vec4(vColor, soft * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
      }),
    [],
  );

  const cloudRingBandMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uTint: { value: new THREE.Color('#bae6fd').lerp(primaryColor, 0.18) },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vLocalPos;
          void main() {
            vUv = uv;
            vLocalPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uTint;
          varying vec2 vUv;
          varying vec3 vLocalPos;
          void main() {
            float r = length(vLocalPos.xy);
            float radial = smoothstep(1.74, 1.92, r) * (1.0 - smoothstep(2.12, 2.34, r));
            float ang = atan(vLocalPos.y, vLocalPos.x);
            float streak = 0.55 + 0.45 * sin(ang * 5.0 - uTime * 1.4 + r * 6.0);
            gl_FragColor = vec4(uTint, radial * streak * uOpacity * 0.42);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [primaryColor],
  );

  // --- 7. Stage 4: Law Seed Meteor Tail (<Points> + Luminous Streak Cone) & Impact Shockwave ---
  const meteorTailCount = 360;
  const meteorTailData = useMemo(() => {
    const pos = new Float32Array(meteorTailCount * 3);
    const col = new Float32Array(meteorTailCount * 3);
    const sizes = new Float32Array(meteorTailCount);
    const tmp = new THREE.Color();
    const c1 = new THREE.Color('#fef9c3');
    const c2 = accentColor;
    const c3 = primaryColor;

    for (let i = 0; i < meteorTailCount; i += 1) {
      const t = i / meteorTailCount;
      if (t < 0.35) {
        tmp.copy(c1).lerp(c2, t / 0.35);
      } else {
        tmp.copy(c2).lerp(c3, (t - 0.35) / 0.65);
      }
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
      sizes[i] = (1.0 - t * 0.72) * (0.85 + (i % 5) * 0.14);
    }
    return { pos, col, sizes };
  }, [accentColor, primaryColor]);

  const meteorTailMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
        },
        vertexShader: `
          attribute float aSize;
          varying vec3 vColor;
          void main() {
            vColor = color;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp((38.0 * aSize) / max(1.0, -mvPos.z), 2.5, 22.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          uniform float uOpacity;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float glow = pow(1.0 - d * 2.0, 1.35);
            gl_FragColor = vec4(vColor * 1.65, glow * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      }),
    [],
  );

  const meteorStreakMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uHeadColor: { value: new THREE.Color('#fef9c3') },
          uTailColor: { value: primaryColor.clone() },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          uniform vec3 uHeadColor;
          uniform vec3 uTailColor;
          varying vec2 vUv;
          void main() {
            // ConeGeometry uv.y goes 0 at base (trailing end) -> 1 at tip (meteor head)
            float along = pow(clamp(vUv.y, 0.0, 1.0), 1.35);
            vec3 col = mix(uTailColor, uHeadColor, along);
            gl_FragColor = vec4(col * 1.85, along * uOpacity * 0.72);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [primaryColor],
  );

  const impactRingMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uColor: { value: primaryColor.clone().lerp(new THREE.Color('#fde047'), 0.48) },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            gl_FragColor = vec4(uColor * 1.6, uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [primaryColor],
  );

  // --- 8. Stage 4: 3D Sprouting Forest Canopy Instances on Continents ---
  const forestSpecs = useMemo(() => {
    const items: Array<{
      dir: THREE.Vector3;
      surfaceR: number;
      maxScale: number;
      angDist: number;
      color: THREE.Color;
    }> = [];
    const canopyBaseA = new THREE.Color('#15803d');
    const canopyBaseB = new THREE.Color('#4ade80');
    const canopyTint = primaryColor;

    const candidates = 920;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < candidates && items.length < 180; i += 1) {
      const y = 1 - (i / (candidates - 1)) * 2;
      const rSlice = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const nx = Math.cos(theta) * rSlice;
      const nz = Math.sin(theta) * rSlice;
      const elev = sampleContinentElevation(nx, y, nz);

      if (elev >= 0.035 && elev <= 0.34) {
        const dir = new THREE.Vector3(nx, y, nz).normalize();
        const landPush = Math.max(-0.08, elev) * 0.21;
        const ridgePush = Math.max(0, Math.min(1, (elev - 0.14) / 0.42)) * 0.14;
        const surfaceR = PLANET_BASE_RADIUS + landPush + ridgePush;
        const angDist = Math.acos(clamp01(dir.dot(_impactNormal)));
        const col = canopyBaseA
          .clone()
          .lerp(canopyBaseB, (i * 0.37) % 1)
          .lerp(canopyTint, 0.12);

        items.push({
          dir,
          surfaceR,
          maxScale: 0.042 + ((i * 19) % 10) * 0.0028,
          angDist,
          color: col,
        });
      }
    }
    return items;
  }, [primaryColor]);

  const forestGeometry = useMemo(() => new THREE.ConeGeometry(0.85, 2.2, 6), []);
  const forestMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        roughness: 0.78,
        metalness: 0.05,
        flatShading: true,
      }),
    [],
  );

  // Capital of Civilization surface anchor at _impactNormal
  const capitalSurfaceTransform = useMemo(() => {
    const elev = sampleContinentElevation(_impactNormal.x, _impactNormal.y, _impactNormal.z);
    const landPush = Math.max(-0.08, elev) * 0.21;
    const ridgePush = Math.max(0, Math.min(1, (elev - 0.14) / 0.42)) * 0.14;
    const r = PLANET_BASE_RADIUS + landPush + ridgePush;
    const pos = _impactNormal.clone().multiplyScalar(r);
    const quat = new THREE.Quaternion().setFromUnitVectors(_upAxis, _impactNormal);
    return { pos, quat };
  }, []);

  // Initialize forest instance colors & zero scales once
  useEffect(() => {
    const inst = forestInstancedRef.current;
    if (!inst) return;
    forestSpecs.forEach((spec, i) => {
      _scaleScratch.set(0, 0, 0);
      _quatScratch.setFromUnitVectors(_upAxis, spec.dir);
      _posScratch.copy(spec.dir).multiplyScalar(spec.surfaceR);
      _matScratch.compose(_posScratch, _quatScratch, _scaleScratch);
      inst.setMatrixAt(i, _matScratch);
      inst.setColorAt(i, spec.color);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [forestSpecs]);

  // Dispose manually memoized geometries and materials on unmount
  useEffect(() => {
    return () => {
      dustMaterial.dispose();
      moltenCoreMaterial.dispose();
      coronaMaterial.dispose();
      planetMaterial.dispose();
      oceanMaterial.dispose();
      steamMaterial.dispose();
      cloudShellMaterial.dispose();
      atmosphereMaterial.dispose();
      cloudRingPointsMaterial.dispose();
      cloudRingBandMaterial.dispose();
      meteorTailMaterial.dispose();
      meteorStreakMaterial.dispose();
      impactRingMaterial.dispose();
      forestGeometry.dispose();
      forestMaterial.dispose();
    };
  }, [
    dustMaterial,
    moltenCoreMaterial,
    coronaMaterial,
    planetMaterial,
    oceanMaterial,
    steamMaterial,
    cloudShellMaterial,
    atmosphereMaterial,
    cloudRingPointsMaterial,
    cloudRingBandMaterial,
    meteorTailMaterial,
    meteorStreakMaterial,
    impactRingMaterial,
    forestGeometry,
    forestMaterial,
  ]);

  // Pre-compute impact ring orientation tangent to _impactNormal
  const impactRingQuat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), _impactNormal),
    [],
  );

  // Main 4-Stage 12-Second Genesis Animation Loop
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const timeScale = prefersReducedMotion ? 1.85 : isSkipping ? 4.8 : 1.0;
    const t = Math.min(TOTAL_DURATION, elapsedRef.current + dt * timeScale);
    elapsedRef.current = t;

    // Gentle orbital spin of distant stars
    if (starFieldRef.current && !prefersReducedMotion) {
      starFieldRef.current.rotation.y += dt * 0.014;
    }

    // -------------------------------------------------------------------------
    // STAGE 1 (0s – 3.0s): Cosmic Dust Spiral (<Points>) -> Molten Core
    // -------------------------------------------------------------------------
    const s1 = clamp01(t / STAGE_2_START);
    const dustCollapse = easeInOutCubic(smoothstep(0.1, 3.05, t));
    const dustFade = 1.0 - smoothstep(2.55, 3.65, t);

    if (dustPointsRef.current) {
      dustPointsRef.current.visible = dustFade > 0.01;
      if (dustPointsRef.current.visible) {
        const posAttr = dustPointsRef.current.geometry.attributes
          .position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const params = dustData.initialParams;

        for (let i = 0; i < dustCount; i += 1) {
          const baseR = params[i * 4];
          const baseAng = params[i * 4 + 1];
          const baseY = params[i * 4 + 2];
          const speed = params[i * 4 + 3];

          const curR = THREE.MathUtils.lerp(baseR, 0.16, dustCollapse);
          const curAng = baseAng + t * speed * (1.0 + dustCollapse * 2.1);
          const curY = baseY * (1.0 - dustCollapse * 0.88);

          arr[i * 3] = Math.cos(curAng) * curR;
          arr[i * 3 + 1] = curY;
          arr[i * 3 + 2] = Math.sin(curAng) * curR;
        }
        posAttr.needsUpdate = true;
      }
    }
    dustMaterial.uniforms.uOpacity.value = dustFade * (0.42 + 0.58 * smoothstep(0, 0.45, t));
    dustMaterial.uniforms.uPointScale.value = 1.0 + s1 * 0.4;

    // Molten core scales up during Stage 1, then hides inside the cooling crust in Stage 2
    const coreGrow = easeOutCubic(smoothstep(0.25, 2.75, t));
    const coreScale = 0.06 + coreGrow * 1.3;
    const coreFadeOut = 1.0 - smoothstep(3.15, 4.35, t);
    if (moltenCoreRef.current) {
      moltenCoreRef.current.visible = coreFadeOut > 0.01;
      moltenCoreRef.current.scale.setScalar(coreScale);
      moltenCoreRef.current.rotation.y += dt * 0.34;
    }
    moltenCoreMaterial.uniforms.uTime.value = t;
    moltenCoreMaterial.uniforms.uHeat.value = (0.85 + 0.52 * coreGrow) * coreFadeOut;

    if (coronaHaloRef.current) {
      coronaHaloRef.current.visible = coreFadeOut > 0.01;
      coronaHaloRef.current.scale.setScalar(1.12 + coreGrow * 0.78);
    }
    coronaMaterial.uniforms.uOpacity.value = 0.82 * coreGrow * coreFadeOut;

    if (coreLightRef.current) {
      const flicker = 0.92 + Math.sin(t * 9.5) * 0.08;
      coreLightRef.current.intensity = 5.2 * coreGrow * flicker * (1.0 - smoothstep(3.1, 5.5, t));
    }

    // -------------------------------------------------------------------------
    // STAGE 2 (3.0s – 6.0s): Cooling Crust, Continents & Mountain Uplift
    // -------------------------------------------------------------------------
    const crustAppear = easeOutCubic(smoothstep(2.75, 4.05, t));
    const mountainRise = easeOutCubic(smoothstep(3.1, 6.0, t));
    const crustCooling = easeInOutCubic(smoothstep(3.0, 6.1, t));

    if (planetMeshRef.current) {
      planetMeshRef.current.visible = crustAppear > 0.005;
    }
    planetMaterial.uniforms.uTime.value = t;
    planetMaterial.uniforms.uCrustScale.value = crustAppear;
    planetMaterial.uniforms.uMountainRise.value = mountainRise;
    planetMaterial.uniforms.uCooling.value = crustCooling;

    // Subtle steady planetary rotation (slowing gently as camera dives onto the capital)
    if (planetGroupRef.current) {
      const spinDamp = 1.0 - smoothstep(8.9, 10.6, t) * 0.88;
      planetGroupRef.current.rotation.y += dt * 0.18 * spinDamp;
    }

    // -------------------------------------------------------------------------
    // STAGE 3 (6.0s – 9.0s): Luminous Oceans Rising, Steam Plumes & Cloud Ring
    // -------------------------------------------------------------------------
    const oceanRise = easeOutCubic(smoothstep(STAGE_3_START, 8.2, t));
    if (oceanMeshRef.current) {
      oceanMeshRef.current.visible = oceanRise > 0.005;
      const oceanScale = THREE.MathUtils.lerp(1.22, OCEAN_TARGET_SCALE, oceanRise);
      oceanMeshRef.current.scale.setScalar(oceanScale);
    }
    oceanMaterial.uniforms.uTime.value = t;
    oceanMaterial.uniforms.uOpacity.value = clamp01(smoothstep(STAGE_3_START, 6.85, t) * 0.93);

    // Rising water vapor / steam plumes where oceans meet hot crust
    const steamEnvelope =
      smoothstep(5.85, 6.6, t) * (1.0 - smoothstep(8.35, 9.4, t));
    if (steamPointsRef.current) {
      steamPointsRef.current.visible = steamEnvelope > 0.01;
      if (steamPointsRef.current.visible) {
        const posAttr = steamPointsRef.current.geometry.attributes
          .position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const meta = steamData.meta;
        for (let i = 0; i < steamData.count; i += 1) {
          const ux = meta[i * 5];
          const uy = meta[i * 5 + 1];
          const uz = meta[i * 5 + 2];
          const baseR = meta[i * 5 + 3];
          const phase = meta[i * 5 + 4];
          const cycle = (t * 0.55 + phase) % 1;
          const lift = cycle * 0.38;

          // Build orthogonal tangent swirl without heap allocation
          _tangentA.set(-uz, 0, ux);
          if (_tangentA.lengthSq() < 0.001) _tangentA.set(1, 0, 0);
          _tangentA.normalize();
          _tangentB.set(uy * _tangentA.z - uz * _tangentA.y, uz * _tangentA.x - ux * _tangentA.z, ux * _tangentA.y - uy * _tangentA.x);

          const swirl = Math.sin(cycle * Math.PI * 2 + phase * 6.28) * 0.045 * cycle;
          const r = baseR + lift;
          arr[i * 3] = ux * r + _tangentA.x * swirl + _tangentB.x * swirl * 0.5;
          arr[i * 3 + 1] = uy * r + _tangentA.y * swirl + _tangentB.y * swirl * 0.5;
          arr[i * 3 + 2] = uz * r + _tangentA.z * swirl + _tangentB.z * swirl * 0.5;
        }
        posAttr.needsUpdate = true;
      }
    }
    steamMaterial.uniforms.uOpacity.value = steamEnvelope;

    // Cloud shell & outer Rayleigh atmosphere
    const cloudFade = smoothstep(6.35, 8.75, t);
    if (cloudShellRef.current) {
      cloudShellRef.current.visible = cloudFade > 0.01;
      cloudShellRef.current.rotation.y += dt * 0.065;
    }
    cloudShellMaterial.uniforms.uTime.value = t;
    cloudShellMaterial.uniforms.uOpacity.value = cloudFade * 0.55;

    if (atmosphereRef.current) {
      atmosphereRef.current.visible = cloudFade > 0.01;
    }
    atmosphereMaterial.uniforms.uOpacity.value = cloudFade * 0.68;

    // Equatorial atmospheric cloud ring condensing around the planet
    const ringForm = easeOutCubic(smoothstep(6.2, 8.8, t));
    const ringFadeLate = 1.0 - smoothstep(10.85, 11.75, t);
    if (cloudRingGroupRef.current) {
      cloudRingGroupRef.current.visible = ringForm > 0.01 && ringFadeLate > 0.01;
      cloudRingGroupRef.current.rotation.y += dt * 0.32;
    }
    if (cloudRingPointsRef.current && cloudRingGroupRef.current?.visible) {
      const posAttr = cloudRingPointsRef.current.geometry.attributes
        .position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = cloudRingData.base;
      const spreadScale = THREE.MathUtils.lerp(1.55, 1.0, ringForm);

      for (let i = 0; i < cloudRingCount; i += 1) {
        const r = base[i * 3] * spreadScale;
        const ang = base[i * 3 + 1] + t * 0.24;
        const y = base[i * 3 + 2] * (2.0 - ringForm);
        arr[i * 3] = Math.cos(ang) * r;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = Math.sin(ang) * r;
      }
      posAttr.needsUpdate = true;
    }
    cloudRingPointsMaterial.uniforms.uOpacity.value = ringForm * ringFadeLate * 0.72;
    cloudRingBandMaterial.uniforms.uTime.value = t;
    cloudRingBandMaterial.uniforms.uOpacity.value = ringForm * ringFadeLate;

    // -------------------------------------------------------------------------
    // STAGE 4 (9.0s – 12.0s): Law Seed Meteor Strike, Forests, Capital & Dive
    // -------------------------------------------------------------------------
    const meteorProgress = clamp01((t - STAGE_4_START) / (METEOR_IMPACT_TIME - STAGE_4_START));
    const meteorActive = t >= STAGE_4_START && t <= METEOR_IMPACT_TIME + 0.09;

    const startLocalX = 3.5;
    const startLocalY = 3.85;
    const startLocalZ = 4.1;
    const targetX = _impactNormal.x * (PLANET_BASE_RADIUS + 0.14);
    const targetY = _impactNormal.y * (PLANET_BASE_RADIUS + 0.14);
    const targetZ = _impactNormal.z * (PLANET_BASE_RADIUS + 0.14);

    if (meteorGroupRef.current) {
      meteorGroupRef.current.visible = meteorActive;
      if (meteorActive) {
        const curveT = Math.pow(meteorProgress, 1.42);
        const arcLift = Math.sin(curveT * Math.PI) * 0.92;
        _meteorPos.set(
          THREE.MathUtils.lerp(startLocalX, targetX, curveT) + arcLift * 0.35,
          THREE.MathUtils.lerp(startLocalY, targetY, curveT) + arcLift * 0.45,
          THREE.MathUtils.lerp(startLocalZ, targetZ, curveT),
        );
        const prevT = Math.max(0, curveT - 0.05);
        const prevLift = Math.sin(prevT * Math.PI) * 0.92;
        _meteorPrevPos.set(
          THREE.MathUtils.lerp(startLocalX, targetX, prevT) + prevLift * 0.35,
          THREE.MathUtils.lerp(startLocalY, targetY, prevT) + prevLift * 0.45,
          THREE.MathUtils.lerp(startLocalZ, targetZ, prevT),
        );
        _meteorDir.subVectors(_meteorPos, _meteorPrevPos).normalize();
        meteorGroupRef.current.position.copy(_meteorPos);
        meteorGroupRef.current.rotation.x += dt * 4.5;
        meteorGroupRef.current.rotation.y += dt * 5.2;

        // Luminous plasma streak cone behind the meteor
        if (meteorStreakRef.current) {
          meteorStreakRef.current.visible = true;
          _quatScratch.setFromUnitVectors(_upAxis, _meteorDir);
          meteorStreakRef.current.quaternion.copy(_quatScratch);
          _posScratch.copy(_meteorPos).addScaledVector(_meteorDir, -1.18);
          meteorStreakRef.current.position.copy(_posScratch);
        }

        // Dense helical comet particle tail behind _meteorPos
        if (meteorTailRef.current) {
          const tailAttr = meteorTailRef.current.geometry.attributes
            .position as THREE.BufferAttribute;
          const tArr = tailAttr.array as Float32Array;
          _tangentA.set(-_meteorDir.z, 0, _meteorDir.x);
          if (_tangentA.lengthSq() < 0.001) _tangentA.set(1, 0, 0);
          _tangentA.normalize();
          _tangentB.crossVectors(_meteorDir, _tangentA).normalize();

          for (let i = 0; i < meteorTailCount; i += 1) {
            const frac = i / meteorTailCount;
            const spiralAng = frac * 18.0 - t * 14.0 + i * 0.4;
            const spread = (0.02 + frac * 0.16) * (0.65 + (i % 3) * 0.25);
            const offA = Math.cos(spiralAng) * spread;
            const offB = Math.sin(spiralAng) * spread;

            tArr[i * 3] =
              _meteorPos.x - _meteorDir.x * frac * 2.45 + _tangentA.x * offA + _tangentB.x * offB;
            tArr[i * 3 + 1] =
              _meteorPos.y - _meteorDir.y * frac * 2.45 + _tangentA.y * offA + _tangentB.y * offB;
            tArr[i * 3 + 2] =
              _meteorPos.z - _meteorDir.z * frac * 2.45 + _tangentA.z * offA + _tangentB.z * offB;
          }
          tailAttr.needsUpdate = true;
        }
      } else if (meteorStreakRef.current) {
        meteorStreakRef.current.visible = false;
      }
    }
    const meteorFadeOut = meteorActive
      ? 1.0 - smoothstep(METEOR_IMPACT_TIME - 0.05, METEOR_IMPACT_TIME + 0.09, t)
      : 0;
    meteorTailMaterial.uniforms.uOpacity.value = meteorFadeOut;
    meteorStreakMaterial.uniforms.uOpacity.value = meteorFadeOut;

    // Impact shockwave, forest greening wave & capital beacon
    const postImpact = Math.max(0, t - METEOR_IMPACT_TIME);
    const waveProgress = clamp01(postImpact / 1.35);
    const waveRadius = waveProgress * 3.25;
    const greeningProgress = easeOutCubic(clamp01(postImpact / 0.95));
    const capitalEmergence = easeOutCubic(smoothstep(METEOR_IMPACT_TIME + 0.2, TOTAL_DURATION - 0.35, t));

    planetMaterial.uniforms.uGreening.value = greeningProgress;
    planetMaterial.uniforms.uWaveRadius.value = waveRadius;
    planetMaterial.uniforms.uCapitalGlow.value = capitalEmergence;

    if (capitalGroupRef.current) {
      capitalGroupRef.current.visible = capitalEmergence > 0.01;
      capitalGroupRef.current.scale.setScalar(Math.max(0.01, capitalEmergence));
    }

    if (impactRingRef.current) {
      const showRing = postImpact > 0 && postImpact < 1.3;
      impactRingRef.current.visible = showRing;
      if (showRing) {
        const ringScale = 0.15 + easeOutCubic(postImpact / 1.25) * 2.4;
        impactRingRef.current.position
          .copy(_impactNormal)
          .multiplyScalar(PLANET_BASE_RADIUS + 0.18);
        impactRingRef.current.quaternion.copy(impactRingQuat);
        impactRingRef.current.scale.setScalar(ringScale);
        impactRingMaterial.uniforms.uOpacity.value = (1.0 - postImpact / 1.3) * 0.98;
      }
    }

    if (impactLightRef.current) {
      const flash =
        t >= METEOR_IMPACT_TIME - 0.15
          ? Math.exp(-Math.pow((t - METEOR_IMPACT_TIME) / 0.28, 2)) * 8.5
          : 0;
      impactLightRef.current.position.copy(_impactNormal).multiplyScalar(PLANET_BASE_RADIUS + 0.45);
      impactLightRef.current.intensity = flash;
    }

    // Sprout 3D Forest Canopies on continents as the greening wave sweeps across
    const forestInst = forestInstancedRef.current;
    if (forestInst) {
      const showForests = postImpact > 0.02;
      forestInst.visible = showForests;
      if (showForests) {
        for (let i = 0; i < forestSpecs.length; i += 1) {
          const spec = forestSpecs[i];
          const localReach = clamp01((waveRadius - spec.angDist) / 0.45);
          const pop =
            localReach <= 0
              ? 0
              : localReach < 1
                ? Math.sin(localReach * Math.PI * 0.68) * 1.12
                : 1.0;
          const finalS = spec.maxScale * pop;
          _scaleScratch.set(finalS, finalS * 1.25, finalS);
          _quatScratch.setFromUnitVectors(_upAxis, spec.dir);
          _posScratch.copy(spec.dir).multiplyScalar(spec.surfaceR + finalS * 0.55);
          _matScratch.compose(_posScratch, _quatScratch, _scaleScratch);
          forestInst.setMatrixAt(i, _matScratch);
        }
        forestInst.instanceMatrix.needsUpdate = true;
      }
    }

    // -------------------------------------------------------------------------
    // Camera Choreography: Cosmic Wide -> Core Orbit -> Close Formation -> Soft Capital Landing
    // -------------------------------------------------------------------------
    const diveProgress = easeInOutCubic(smoothstep(DIVE_START, TOTAL_DURATION, t));

    if (diveProgress < 0.001) {
      sampleOrbitCam(t, _camGoal);
      _lookGoal.set(0, 0, 0);
    } else {
      const rotY = planetGroupRef.current ? planetGroupRef.current.rotation.y : 0;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const wx = _impactNormal.x * cosR + _impactNormal.z * sinR;
      const wy = _impactNormal.y;
      const wz = -_impactNormal.x * sinR + _impactNormal.z * cosR;

      sampleOrbitCam(DIVE_START, _posScratch);

      // Soft isometric landing hovering gently over the newly founded capital citadel
      const endX = wx * 1.94 + 0.36;
      const endY = wy * 1.94 + 0.64;
      const endZ = wz * 1.94 + 0.36;

      _camGoal.set(
        THREE.MathUtils.lerp(_posScratch.x, endX, diveProgress),
        THREE.MathUtils.lerp(_posScratch.y, endY, diveProgress),
        THREE.MathUtils.lerp(_posScratch.z, endZ, diveProgress),
      );
      _lookGoal.set(
        THREE.MathUtils.lerp(0, wx * 1.38, diveProgress),
        THREE.MathUtils.lerp(0, wy * 1.38, diveProgress),
        THREE.MathUtils.lerp(0, wz * 1.38, diveProgress),
      );
    }

    const camAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-4.8 * dt);
    camera.position.lerp(_camGoal, camAlpha);
    _lookCurrent.lerp(_lookGoal, camAlpha);
    camera.lookAt(_lookCurrent);

    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera) {
      const targetFov = THREE.MathUtils.lerp(40, 52, diveProgress);
      if (Math.abs(persp.fov - targetFov) > 0.05) {
        persp.fov = targetFov;
        persp.updateProjectionMatrix();
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#040712']} />
      <GenesisStudioEnvironment />

      {/* 3-Point Lighting Rig */}
      <hemisphereLight args={['#93c5fd', '#0f172a', 0.9]} />
      <directionalLight position={[6, 7, 5]} intensity={2.25} color="#fff7ed" />
      <directionalLight position={[-6, -3, -5]} intensity={0.75} color={seedSkin.primaryColor} />
      <pointLight ref={coreLightRef} position={[0, 0, 0]} intensity={0} distance={15} color="#fb923c" />

      {/* Background Deep Space Starfield */}
      <Points
        ref={starFieldRef}
        positions={starPositions}
        colors={starColors}
        stride={3}
        frustumCulled={false}
      >
        <pointsMaterial
          size={0.14}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.88}
          depthWrite={false}
        />
      </Points>

      {/* Stage 1: Swirling Cosmic Dust (<Points>) */}
      <Points
        ref={dustPointsRef}
        positions={dustData.positions}
        colors={dustData.colors}
        stride={3}
        frustumCulled={false}
      >
        <primitive object={dustMaterial} attach="material" />
      </Points>

      {/* Stage 1: Molten Core + Corona Halo */}
      <mesh ref={moltenCoreRef} scale={0.06}>
        <icosahedronGeometry args={[1, 5]} />
        <primitive object={moltenCoreMaterial} attach="material" />
      </mesh>
      <mesh ref={coronaHaloRef} scale={1.1}>
        <sphereGeometry args={[1, 32, 24]} />
        <primitive object={coronaMaterial} attach="material" />
      </mesh>

      {/* Stages 2, 3, 4: Planetary Group */}
      <group ref={planetGroupRef}>
        {/* Crust, Continents, Mountains & Greening Forests */}
        <mesh ref={planetMeshRef} visible={false}>
          <icosahedronGeometry args={[1, 6]} />
          <primitive object={planetMaterial} attach="material" />
        </mesh>

        {/* Stage 3: Rising Luminous Oceans */}
        <mesh ref={oceanMeshRef} visible={false} scale={1.22}>
          <icosahedronGeometry args={[1, 5]} />
          <primitive object={oceanMaterial} attach="material" />
        </mesh>

        {/* Stage 3: Rising Water Vapor / Steam Plumes */}
        <Points
          ref={steamPointsRef}
          positions={steamData.pos}
          colors={steamData.col}
          stride={3}
          visible={false}
          frustumCulled={false}
        >
          <primitive object={steamMaterial} attach="material" />
        </Points>

        {/* Stage 3: Atmospheric Cloud Shell */}
        <mesh ref={cloudShellRef} visible={false}>
          <sphereGeometry args={[1.48, 48, 36]} />
          <primitive object={cloudShellMaterial} attach="material" />
        </mesh>

        {/* Stage 3: Outer Atmosphere Fresnel Rim */}
        <mesh ref={atmosphereRef} visible={false}>
          <sphereGeometry args={[1.62, 48, 36]} />
          <primitive object={atmosphereMaterial} attach="material" />
        </mesh>

        {/* Stage 3: Tilted Equatorial Atmospheric Cloud Ring */}
        <group ref={cloudRingGroupRef} visible={false} rotation={[0.26, 0, -0.18]}>
          <Points
            ref={cloudRingPointsRef}
            positions={cloudRingData.pos}
            colors={cloudRingData.col}
            stride={3}
            frustumCulled={false}
          >
            <primitive object={cloudRingPointsMaterial} attach="material" />
          </Points>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.72, 2.36, 96]} />
            <primitive object={cloudRingBandMaterial} attach="material" />
          </mesh>
        </group>

        {/* Stage 4: 3D Sprouting Forest Canopies on Continents */}
        <instancedMesh
          ref={forestInstancedRef}
          args={[forestGeometry, forestMaterial, forestSpecs.length]}
          visible={false}
          frustumCulled={false}
        />

        {/* Stage 4: First Capital Citadel emerging at impact valley */}
        <group
          ref={capitalGroupRef}
          position={capitalSurfaceTransform.pos}
          quaternion={capitalSurfaceTransform.quat}
          visible={false}
        >
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.075, 0.095, 0.03, 16]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.075, 0]}>
            <coneGeometry args={[0.042, 0.14, 6]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={1.65}
              metalness={0.5}
              roughness={0.2}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.105, 0.13, 32]} />
            <meshBasicMaterial
              color="#fde047"
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>

        {/* Stage 4: Law Seed Meteor + Luminous Streak + Comet Tail */}
        <group ref={meteorGroupRef} visible={false}>
          <mesh>
            <octahedronGeometry args={[0.15, 0]} />
            <meshStandardMaterial
              color={seedSkin.primaryColor}
              emissive={seedSkin.primaryColor}
              emissiveIntensity={2.6}
              roughness={0.18}
              metalness={0.62}
              toneMapped={false}
            />
          </mesh>
          <mesh scale={1.7}>
            <icosahedronGeometry args={[0.14, 2]} />
            <meshBasicMaterial
              color={seedSkin.accentColor}
              transparent
              opacity={0.62}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <pointLight intensity={3.8} distance={6} color={seedSkin.primaryColor} />
        </group>

        {/* Continuous Luminous Plasma Streak behind Meteor */}
        <mesh ref={meteorStreakRef} visible={false}>
          <coneGeometry args={[0.19, 2.35, 16, 1, true]} />
          <primitive object={meteorStreakMaterial} attach="material" />
        </mesh>

        <Points
          ref={meteorTailRef}
          positions={meteorTailData.pos}
          colors={meteorTailData.col}
          stride={3}
          frustumCulled={false}
        >
          <bufferAttribute
            attach="geometry-attributes-aSize"
            args={[meteorTailData.sizes, 1]}
          />
          <primitive object={meteorTailMaterial} attach="material" />
        </Points>

        {/* Stage 4: Impact Shockwave Pulse Ring & Flash Light */}
        <mesh ref={impactRingRef} visible={false}>
          <ringGeometry args={[0.78, 1.0, 64]} />
          <primitive object={impactRingMaterial} attach="material" />
        </mesh>
        <pointLight ref={impactLightRef} intensity={0} distance={9} color={seedSkin.primaryColor} />
      </group>
    </>
  );
};

interface StageSubtitleInfo {
  stageNumber: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
}

export const PlanetGenesisSequence: React.FC<PlanetGenesisSequenceProps> = ({
  seedSkin,
  planetName,
  raceName,
  onComplete,
}) => {
  const elapsedRef = useRef(0);
  const completedRef = useRef(false);
  const [stageIndex, setStageIndex] = useState<0 | 1 | 2 | 3>(0);
  const [progressPct, setProgressPct] = useState(0);
  const [fadeOpacity, setFadeOpacity] = useState(1);
  const [isSkipping, setIsSkipping] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const webglInfo = useMemo(() => detectGenesisWebGL(), []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const triggerComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const handleSkip = useCallback(() => {
    if (completedRef.current || isSkipping) return;
    setIsSkipping(true);
    setFadeOpacity(0);
    window.setTimeout(() => {
      triggerComplete();
    }, 280);
  }, [isSkipping, triggerComplete]);

  // Sync stage subtitles, subtle bottom progress bar & smooth fade-out from elapsedRef
  useEffect(() => {
    let rafId = 0;
    const startWallTime = performance.now();

    const syncHud = () => {
      if (!webglInfo.canRender || contextLost) {
        const wallSec = (performance.now() - startWallTime) / 1000;
        elapsedRef.current = Math.min(TOTAL_DURATION, wallSec * (isSkipping ? 4.8 : 1));
      }

      const t = elapsedRef.current;
      const nextStage: 0 | 1 | 2 | 3 =
        t < STAGE_2_START
          ? 0
          : t < STAGE_3_START
            ? 1
            : t < STAGE_4_START
              ? 2
              : 3;

      setStageIndex((prev) => (prev !== nextStage ? nextStage : prev));
      setProgressPct(Math.round((t / TOTAL_DURATION) * 100));

      if (!isSkipping && t >= FADE_OUT_START) {
        const fade = 1 - smoothstep(FADE_OUT_START, TOTAL_DURATION, t);
        setFadeOpacity(fade);
      }

      if (t >= TOTAL_DURATION - 0.02) {
        triggerComplete();
        return;
      }

      rafId = window.requestAnimationFrame(syncHud);
    };

    rafId = window.requestAnimationFrame(syncHud);
    return () => window.cancelAnimationFrame(rafId);
  }, [contextLost, isSkipping, triggerComplete, webglInfo.canRender]);

  const stages: readonly StageSubtitleInfo[] = useMemo(() => {
    const resolvedPlanet = planetName?.trim() || 'دنیای نو';
    return [
      {
        stageNumber: 1,
        title: 'پیدایش هسته کیهانی',
        subtitle: 'گردآمدن غبار کیهانی در ژرفای فضا و شعله‌ور شدن نخستین هسته مذاب...',
      },
      {
        stageNumber: 2,
        title: 'تکوین پوسته و کوه‌ها',
        subtitle: 'سرد شدن گدازه‌های اولیه، بالا آمدن رشته‌کوه‌ها و شکل‌گیری قاره‌ها...',
      },
      {
        stageNumber: 3,
        title: 'آفرینش اقیانوس‌ها و بخار آب',
        subtitle: 'جاری شدن آب‌های درخشان اقیانوس‌ها، برخاستن بخار و تشکیل چتر ابرهای جوّی...',
      },
      {
        stageNumber: 4,
        title: `فرود ${seedSkin.title} و طلوع پایتخت`,
        subtitle: `اصابت شهاب‌سنگ بذر قانون، رویش جنگل‌ها و فرود بر پایتخت تمدن ${resolvedPlanet}...`,
      },
    ];
  }, [planetName, seedSkin.title]);

  const activeStage = stages[stageIndex] ?? stages[0];

  const fallbackBackdrop = (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-6 text-center"
      style={{
        background: `radial-gradient(circle at 50% 45%, ${seedSkin.primaryColor}33, #040712 72%)`,
      }}
    >
      <div
        className="w-28 h-28 rounded-full flex items-center justify-center text-5xl border-2 mb-4"
        style={{
          borderColor: seedSkin.primaryColor,
          backgroundColor: 'rgba(11, 16, 34, 0.9)',
          boxShadow: `0 0 42px ${seedSkin.primaryColor}55`,
        }}
        aria-hidden="true"
      >
        {seedSkin.icon || '🪐'}
      </div>
      <div className="text-base font-black text-amber-200">
        آفرینش سیاره {planetName || 'جدید'}
      </div>
    </div>
  );

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="توالی سه‌بعدی پیدایش و آفرینش سیاره"
      className="fixed inset-0 z-[90] w-full h-[100dvh] bg-[#040712] text-slate-100 overflow-hidden select-none transition-opacity duration-300 ease-out"
      style={{ opacity: fadeOpacity }}
    >
      {/* Full-viewport 3D WebGL Canvas */}
      <div className="absolute inset-0 w-full h-full">
        {!webglInfo.canRender || contextLost ? (
          fallbackBackdrop
        ) : (
          <GenesisWebGLErrorBoundary fallback={fallbackBackdrop}>
            <Canvas
              dpr={webglInfo.isSoftwareGl ? 1 : [1, 1.5]}
              camera={{ position: [-7.9, 2.75, 7.0], fov: 40, near: 0.1, far: 120 }}
              gl={{
                antialias: !webglInfo.isSoftwareGl,
                powerPreference: 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.15,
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
              <WebGLSceneLifecycleGuard sceneId="planet_genesis" />
              <GenesisScene
                seedSkin={seedSkin}
                elapsedRef={elapsedRef}
                prefersReducedMotion={prefersReducedMotion}
                isSkipping={isSkipping}
              />
            </Canvas>
          </GenesisWebGLErrorBoundary>
        )}
      </div>

      {/* Unobtrusive Top Overlay: Planet Identity + Skip Button */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-10 px-4 sm:px-6 pt-4 sm:pt-5 flex items-center justify-between gap-3">
        <div
          className="pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-amber-300/20 max-w-[68%] truncate"
          style={{ backgroundColor: 'rgba(6, 9, 20, 0.82)' }}
        >
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <div className="min-w-0 truncate text-xs sm:text-sm font-bold text-slate-100">
            <span>{planetName ? `آفرینش ${planetName}` : 'آفرینش سیاره جدید'}</span>
            <span className="mx-1.5 text-slate-500" aria-hidden="true">
              ·
            </span>
            <span style={{ color: seedSkin.primaryColor }}>{seedSkin.title}</span>
            {raceName && (
              <>
                <span className="hidden sm:inline mx-1.5 text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline text-slate-300 font-medium">{raceName}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="pointer-events-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-amber-300/45 bg-[#0b1120]/90 hover:bg-[#162038] text-amber-200 hover:text-amber-100 text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span>رد کردن</span>
          <SkipForward className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      {/* Subtle Bottom Subtitle & Refined Progress Bar */}
      <footer className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 px-4 sm:px-6 pb-4 sm:pb-6 flex flex-col items-center">
        <div
          className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-amber-300/20 px-4 py-3 sm:px-6 sm:py-3.5 space-y-2 shadow-[0_14px_40px_rgba(0,0,0,0.72)]"
          style={{ backgroundColor: 'rgba(6, 9, 20, 0.84)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-amber-300/90 tabular-nums">
            <div className="flex items-center gap-1.5 truncate">
              <span>مرحله {activeStage.stageNumber.toLocaleString('fa-IR')} از ۴</span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-200 font-bold truncate">{activeStage.title}</span>
            </div>
            <span className="text-amber-200/80 shrink-0">
              {progressPct.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.p
              key={`genesis-sub-${activeStage.stageNumber}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="text-center text-xs sm:text-sm font-bold text-slate-100 leading-relaxed [text-wrap:balance]"
            >
              {activeStage.subtitle}
            </motion.p>
          </AnimatePresence>

          {/* Subtle continuous + 4-stage progress bar */}
          <div
            className="w-full h-1 rounded-full overflow-hidden bg-slate-800/80"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="پیشرفت مراحل خلقت سیاره"
          >
            <div
              className="h-full w-full origin-right rounded-full transition-transform duration-100 ease-out"
              style={{
                transform: `scaleX(${Math.max(0.01, progressPct / 100)})`,
                background: `linear-gradient(90deg, ${seedSkin.primaryColor}, #fbbf24, #fef08a)`,
                boxShadow: `0 0 10px ${seedSkin.primaryColor}88`,
              }}
            />
          </div>
        </div>
      </footer>
    </div>
  );
};
